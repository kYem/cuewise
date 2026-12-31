import {
  assertPersisted,
  DEVICE_LOCAL_SETTINGS_KEYS,
  type ExportData,
  type ImportSection,
  logger,
  nextReminderDueDate,
  notifyMutatedBulk,
  QUICK_LINKS_MAX,
  type Reminder,
  type Settings,
  type SyncedCollection,
} from '@cuewise/shared';
import {
  type CollectionLock,
  getCollectionsRaw,
  getConceptCardsRaw,
  getGoalsRaw,
  getHabitHistoryRaw,
  getPomodoroSessionsRaw,
  getQuickLinksRaw,
  getQuotesRaw,
  getRemindersRaw,
  getSettings,
  getSettingsForSync,
  getStoredSettingsKeys,
  type StorageResult,
  setCollectionsRaw,
  setConceptCardsRaw,
  setGoalsRaw,
  setHabitHistoryRaw,
  setPomodoroSessionsRaw,
  setQuickLinksRaw,
  setQuotesRaw,
  setRemindersRaw,
  withCollectionLock,
} from '@cuewise/storage';
import { useSettingsStore } from '../stores/settings-store';
import { useToastStore } from '../stores/toast-store';
import { armMissingReminderAlarms } from './reminder-notifications';

type BackupExtras = Pick<
  ExportData,
  'collections' | 'reminders' | 'habitHistory' | 'conceptCards' | 'quickLinks' | 'settings'
>;

/** Sparse like storage itself, so restoring does not pin today's defaults as choices. */
async function readChosenSettings(): Promise<Partial<Settings>> {
  const [keys, settings] = await Promise.all([getStoredSettingsKeys(), getSettingsForSync()]);
  const chosen = new Set(keys.filter((key) => !DEVICE_LOCAL_SETTINGS_KEYS.includes(key)));
  return Object.fromEntries(Object.entries(settings).filter(([key]) => chosen.has(key)));
}

/** One unreadable section is named rather than costing the user the rest of the backup. */
export async function readBackupExtras(): Promise<{ data: BackupExtras; unreadable: string[] }> {
  const unreadable: string[] = [];
  async function read<T>(label: string, load: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await load();
    } catch (error) {
      logger.error(`Could not read ${label} for the export`, error);
      unreadable.push(label);
      return fallback;
    }
  }
  const [collections, reminders, habitHistory, conceptCards, quickLinks, settings] =
    await Promise.all([
      read('quote collections', getCollectionsRaw, []),
      read('reminders', getRemindersRaw, []),
      read('habit history', getHabitHistoryRaw, []),
      read('concept cards', getConceptCardsRaw, []),
      read('quick links', getQuickLinksRaw, []),
      read<Partial<Settings>>('settings', readChosenSettings, {}),
    ]);
  return {
    data: { collections, reminders, habitHistory, conceptCards, quickLinks, settings },
    unreadable,
  };
}

interface RestoreCounts {
  importedCount: number;
  skippedCount: number;
}

/** `existing` must be the raw stored array: the merge rewrites the whole collection, so a row it lacks is deleted. */
function mergeImport<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  skipDuplicates: boolean
): { merged: T[]; written: T[]; importedCount: number; skippedCount: number } {
  const existingIds = new Set(existing.map((item) => item.id));
  const incomingIds = new Set(incoming.map((item) => item.id));
  const toImport = skipDuplicates ? incoming.filter((item) => !existingIds.has(item.id)) : incoming;

  const merged = skipDuplicates
    ? [...existing, ...toImport]
    : [...existing.filter((e) => !incomingIds.has(e.id)), ...incoming];

  return {
    merged,
    written: toImport,
    importedCount: toImport.length,
    skippedCount: incoming.length - toImport.length,
  };
}

interface ListTarget<T> {
  lock: CollectionLock;
  readRaw: () => Promise<T[]>;
  writeRaw: (items: T[]) => Promise<StorageResult>;
  synced?: SyncedCollection;
}

async function importList<T extends { id: string }>(
  { lock, readRaw, writeRaw, synced }: ListTarget<T>,
  incoming: T[],
  skipDuplicates: boolean
): Promise<RestoreCounts & { written: T[] }> {
  if (incoming.length === 0) {
    return { importedCount: 0, skippedCount: 0, written: [] };
  }
  const { merged, ...outcome } = await withCollectionLock(lock, async () => {
    const next = mergeImport(await readRaw(), incoming, skipDuplicates);
    if (next.importedCount > 0) {
      assertPersisted(await writeRaw(next.merged));
    }
    return next;
  });
  if (synced !== undefined) {
    notifyMutatedBulk(
      synced,
      outcome.written.map((item) => item.id)
    );
  }
  return outcome;
}

/** An old backup must not go off all at once: missed one-offs stay overdue without alerting. */
function withoutMissedAlerts(reminder: Reminder, now: Date): Reminder {
  if (reminder.completed || reminder.paused || new Date(reminder.dueDate) > now) {
    return reminder;
  }
  if (!reminder.recurring) {
    return { ...reminder, notified: true };
  }
  return {
    ...reminder,
    dueDate: nextReminderDueDate(reminder, now).toISOString(),
    notified: false,
  };
}

async function restoreReminders(data: ExportData, skipDuplicates: boolean): Promise<RestoreCounts> {
  await importList(
    {
      lock: 'habitHistory',
      readRaw: getHabitHistoryRaw,
      writeRaw: setHabitHistoryRaw,
      synced: 'habitHistory',
    },
    data.habitHistory,
    skipDuplicates
  );
  const now = new Date();
  const outcome = await importList(
    {
      lock: 'reminders',
      readRaw: getRemindersRaw,
      writeRaw: setRemindersRaw,
      synced: 'reminders',
    },
    data.reminders.map((reminder) => withoutMissedAlerts(reminder, now)),
    skipDuplicates
  );
  if (outcome.written.length > 0) {
    const { failed } = await armMissingReminderAlarms(outcome.written, new Set());
    if (failed.length > 0) {
      useToastStore
        .getState()
        .warning("Reminders restored, but we couldn't schedule all of their alerts.");
    }
  }
  return outcome;
}

async function restoreQuickLinks(
  data: ExportData,
  skipDuplicates: boolean
): Promise<RestoreCounts> {
  if (data.quickLinks.length === 0) {
    return { importedCount: 0, skippedCount: 0 };
  }
  const { importedCount, overflow } = await withCollectionLock('quickLinks', async () => {
    const existing = await getQuickLinksRaw();
    const existingIds = new Set(existing.map((link) => link.id));
    const backedUp = new Map(data.quickLinks.map((link) => [link.id, link]));
    const unpinned = data.quickLinks.filter((link) => !existingIds.has(link.id));
    const added = unpinned.slice(0, Math.max(0, QUICK_LINKS_MAX - existing.length));
    const updatedCount = skipDuplicates ? 0 : data.quickLinks.length - unpinned.length;
    const written = updatedCount + added.length;
    if (written > 0) {
      const pinned = skipDuplicates
        ? existing
        : existing.map((link) => backedUp.get(link.id) ?? link);
      assertPersisted(await setQuickLinksRaw([...pinned, ...added]));
    }
    return { importedCount: written, overflow: unpinned.length - added.length };
  });
  if (overflow > 0) {
    useToastStore
      .getState()
      .warning(`You can pin up to ${QUICK_LINKS_MAX} quick links, so ${overflow} were left out.`);
  }
  return { importedCount, skippedCount: data.quickLinks.length - importedCount };
}

async function restoreSettings(data: ExportData): Promise<RestoreCounts> {
  const total = Object.keys(data.settings).length;
  if (total === 0) {
    return { importedCount: 0, skippedCount: 0 };
  }
  const patch = { ...data.settings };
  const current = await getSettings();
  if (current.note.trim() !== '') {
    delete patch.note;
  }
  const importedCount = Object.keys(patch).length;
  if (importedCount > 0 && !(await useSettingsStore.getState().updateSettings(patch))) {
    throw new Error('The settings in the backup could not be saved');
  }
  return { importedCount, skippedCount: total - importedCount };
}

export async function restoreSection(
  section: ImportSection,
  data: ExportData,
  skipDuplicates: boolean
): Promise<RestoreCounts> {
  switch (section) {
    case 'goals':
      return importList(
        { lock: 'goals', readRaw: getGoalsRaw, writeRaw: setGoalsRaw, synced: 'goals' },
        data.goals,
        skipDuplicates
      );
    case 'quotes':
      return importList(
        { lock: 'quotes', readRaw: getQuotesRaw, writeRaw: setQuotesRaw, synced: 'quotes' },
        data.quotes.map((quote) => ({ ...quote, isCustom: true })),
        skipDuplicates
      );
    case 'collections':
      return importList(
        {
          lock: 'collections',
          readRaw: getCollectionsRaw,
          writeRaw: setCollectionsRaw,
          synced: 'collections',
        },
        data.collections,
        skipDuplicates
      );
    case 'pomodoroSessions':
      return importList(
        {
          lock: 'pomodoroSessions',
          readRaw: getPomodoroSessionsRaw,
          writeRaw: setPomodoroSessionsRaw,
        },
        data.pomodoroSessions,
        skipDuplicates
      );
    case 'reminders':
      return restoreReminders(data, skipDuplicates);
    case 'conceptCards':
      return importList(
        { lock: 'conceptCards', readRaw: getConceptCardsRaw, writeRaw: setConceptCardsRaw },
        data.conceptCards,
        skipDuplicates
      );
    case 'quickLinks':
      return restoreQuickLinks(data, skipDuplicates);
    case 'settings':
      return restoreSettings(data);
  }
}
