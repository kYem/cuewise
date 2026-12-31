import {
  configurePlatform,
  DEFAULT_SETTINGS,
  formatDateString,
  type HabitDay,
  logger,
  type Reminder,
  resetPlatform,
  STORAGE_KEYS,
  type SyncMutationSink,
  storageFailure,
} from '@cuewise/shared';
import * as storage from '@cuewise/storage';
import { recurringReminderFactory, reminderFactory } from '@cuewise/test-utils/factories';
import { fakeNotifier } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { forgetHabit, pruneExpiredHabitDays, recordHabitTick } from '../services/habit-history';
import { recordReminderActivity } from '../services/reminder-activity';
import { reminderNotification } from '../services/reminder-notifications';
import { addReminderPrompt, removeReminderPrompt } from '../services/reminder-prompts';
import { fakeObservableStore } from './__fixtures__/storage-changes.fixtures';
import { deferred } from './__fixtures__/weather-store.fixtures';
import { useReminderStore } from './reminder-store';

vi.mock('../services/reminder-activity', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/reminder-activity')>()),
  recordReminderActivity: vi.fn(() => Promise.resolve()),
}));
const recordActivity = vi.mocked(recordReminderActivity);

vi.mock('../services/reminder-prompts', () => ({
  addReminderPrompt: vi.fn(() => Promise.resolve(true)),
  removeReminderPrompt: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../services/habit-history', () => ({
  recordHabitTick: vi.fn(() => Promise.resolve()),
  forgetHabit: vi.fn(() => Promise.resolve()),
  pruneExpiredHabitDays: vi.fn(() => Promise.resolve()),
}));
const recordTick = vi.mocked(recordHabitTick);
const forget = vi.mocked(forgetHabit);
const pruneExpired = vi.mocked(pruneExpiredHabitDays);

const addPrompt = vi.mocked(addReminderPrompt);
const removePrompt = vi.mocked(removeReminderPrompt);

// Mock storage functions
vi.mock('@cuewise/storage', () => ({
  getReminders: vi.fn(),
  setReminders: vi.fn(),
  getSettings: vi.fn(),
  getHabitHistory: vi.fn(),
  // Faithful, not a stub: reading inside the write is the property under test, so a mock that
  // took the caller's list would let a read hoisted back out of the lock pass.
  updateReminders: vi.fn(async (mutate: (reminders: Reminder[]) => Reminder[]) => {
    const reminders = mutate((await storage.getReminders()) ?? []);
    return { result: await storage.setReminders(reminders), reminders };
  }),
  withCollectionLock: vi.fn(<T>(_lock: string, apply: () => Promise<T>) => apply()),
}));

// Mock toast store with module-level fns so each level is inspectable across getState() calls.
const toastError = vi.fn();
const toastWarning = vi.fn();
const toastSuccess = vi.fn();
vi.mock('./toast-store', () => ({
  useToastStore: {
    getState: () => ({
      error: toastError,
      warning: toastWarning,
      success: toastSuccess,
    }),
  },
}));

const getRemindersMock = vi.mocked(storage.getReminders);
const setRemindersMock = vi.mocked(storage.setReminders);
const getSettingsMock = vi.mocked(storage.getSettings);
const getHabitHistoryMock = vi.mocked(storage.getHabitHistory);

// The Scheduler is injected; assert against it instead of poking chrome.alarms.
const fakeScheduler = {
  deliversInBackground: false,
  persistsAcrossRestarts: false,
  scheduleAt: vi.fn(() => Promise.resolve()),
  cancel: vi.fn(() => Promise.resolve()),
};

/** A resident host that delivers in the background; `persists`: its wakes survive a restart. */
function useHostScheduler(persists: boolean): void {
  configurePlatform({
    scheduler: { ...fakeScheduler, deliversInBackground: true, persistsAcrossRestarts: persists },
  });
}

/**
 * Seeds the store and storage with deliberately different lists — a pull that landed after the
 * store last read. Every writer must persist against `stored`, not the state it can see.
 */
function storageAheadOfStore(inStore: Reminder[], stored: Reminder[]): void {
  useReminderStore.setState({ reminders: inStore });
  getRemindersMock.mockResolvedValue(stored);
}

function persistedIds(): string[] {
  return (setRemindersMock.mock.calls[0][0] as Reminder[]).map((r) => r.id);
}

beforeEach(() => {
  vi.clearAllMocks();
  // The store is a cache of storage, equal to it after every action — which is what lets a test
  // seed with setState or an earlier action and still exercise the read-inside-the-write.
  getRemindersMock.mockImplementation(async () => useReminderStore.getState().reminders);
  setRemindersMock.mockResolvedValue({ success: true });
  getSettingsMock.mockResolvedValue(DEFAULT_SETTINGS);
  getHabitHistoryMock.mockResolvedValue([]);
  configurePlatform({ scheduler: fakeScheduler });
  useReminderStore.setState({
    reminders: [],
    upcomingReminders: [],
    overdueReminders: [],
    habitHistory: [],
    isLoading: false,
    error: null,
  });
});

describe('setReminderPaused', () => {
  it('pauses the reminder and clears the alarm when pausing', async () => {
    const store = useReminderStore.getState();
    await store.addReminder('Move', new Date(Date.now() + 60_000), {
      frequency: 'interval',
      intervalMinutes: 30,
    });
    const id = useReminderStore.getState().reminders[0].id;

    await useReminderStore.getState().setReminderPaused(id, true);

    expect(useReminderStore.getState().reminders[0].paused).toBe(true);
    expect(fakeScheduler.cancel).toHaveBeenCalledWith(`reminder-${id}`);
  });

  it('unpauses the reminder and recreates the alarm when resuming', async () => {
    const store = useReminderStore.getState();
    await store.addReminder('Move', new Date(Date.now() + 60_000), {
      frequency: 'interval',
      intervalMinutes: 30,
    });
    const id = useReminderStore.getState().reminders[0].id;
    await useReminderStore.getState().setReminderPaused(id, true);
    fakeScheduler.scheduleAt.mockClear();

    const beforeResume = Date.now();
    await useReminderStore.getState().setReminderPaused(id, false);

    const resumed = useReminderStore.getState().reminders[0];
    expect(resumed.paused).toBe(false);
    // Resume advances dueDate to the next occurrence (now + interval), not a stale past time.
    expect(new Date(resumed.dueDate).getTime()).toBeGreaterThan(beforeResume);
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith(`reminder-${id}`, expect.any(Date));
  });
});

describe('toggleReminder on a paused recurring reminder', () => {
  const pausedReminder = recurringReminderFactory.build({
    id: 'paused-1',
    text: 'Move',
    dueDate: new Date(Date.now() - 60_000).toISOString(),
    recurring: { frequency: 'interval', intervalMinutes: 30 },
    paused: true,
  });

  it('advances the due date and stays paused without completing or arming an alarm', async () => {
    useReminderStore.setState({ reminders: [pausedReminder] });
    const before = Date.now();

    await useReminderStore.getState().toggleReminder('paused-1');

    const updated = useReminderStore.getState().reminders[0];
    expect(updated.completed).toBe(false);
    expect(updated.paused).toBe(true);
    // Advanced to the next occurrence (now + interval), no longer in the past.
    expect(new Date(updated.dueDate).getTime()).toBeGreaterThan(before);
    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
  });
});

describe('toggleReminder on a reminder with a daily target', () => {
  const water = (dailyTarget: number) =>
    recurringReminderFactory.build({
      id: 'water',
      text: 'Drink water',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      recurring: {
        frequency: 'interval',
        intervalMinutes: 60,
        activeHours: { start: '09:00', end: '18:00' },
        dailyTarget,
      },
    });

  it('counts the Done toward today’s target', async () => {
    useReminderStore.setState({ reminders: [water(8)] });

    await useReminderStore.getState().toggleReminder('water');

    expect(useReminderStore.getState().reminders[0].doneToday).toEqual({
      date: formatDateString(new Date()),
      count: 1,
    });
  });

  it('keeps a met target quiet when the reminder is edited the same day', async () => {
    const met = { ...water(1), doneToday: { date: formatDateString(new Date()), count: 1 } };
    useReminderStore.setState({ reminders: [met] });
    const now = new Date();
    const tomorrowOpening = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0);

    await useReminderStore.getState().updateReminder('water', {
      text: 'Drink more water',
      dueDate: new Date(now.getTime() + 60 * 60_000).toISOString(),
    });

    expect(useReminderStore.getState().reminders[0].dueDate).toBe(tomorrowOpening.toISOString());
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith('reminder-water', tomorrowOpening);
  });

  it('counts an early skip and defers to tomorrow once it meets the target', async () => {
    const upcoming = { ...water(1), dueDate: new Date(Date.now() + 30 * 60_000).toISOString() };
    useReminderStore.setState({ reminders: [upcoming] });
    const now = new Date();
    const tomorrowOpening = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0);

    await useReminderStore.getState().toggleReminder('water');

    expect(useReminderStore.getState().reminders[0].dueDate).toBe(tomorrowOpening.toISOString());
  });

  it('keeps nudging on its interval while the Done stays under the target', async () => {
    useReminderStore.setState({ reminders: [water(8)] });

    await useReminderStore.getState().toggleReminder('water');

    expect(toastSuccess).toHaveBeenCalledWith('Recurring reminder advanced to next occurrence');
  });

  it('stays quiet until tomorrow’s window once the Done meets the target', async () => {
    useReminderStore.setState({ reminders: [water(1)] });
    const now = new Date();
    const tomorrowOpening = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0);

    await useReminderStore.getState().toggleReminder('water');

    expect(useReminderStore.getState().reminders[0].dueDate).toBe(tomorrowOpening.toISOString());
    expect(toastSuccess).toHaveBeenCalledWith('Daily target reached — back tomorrow');
  });
});

describe('toggleReminder on a future recurring reminder', () => {
  it('skips the upcoming interval occurrence (dueDate + cadence, not now + cadence)', async () => {
    const reminder = recurringReminderFactory.build({
      id: 'future-interval',
      text: 'Move',
      dueDate: new Date(Date.now() + 30 * 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    const dueTime = new Date(reminder.dueDate).getTime();
    useReminderStore.setState({ reminders: [reminder] });

    await useReminderStore.getState().toggleReminder('future-interval');

    const updated = useReminderStore.getState().reminders[0];
    // Deterministic: skip anchors to the scheduled dueDate, not to "now".
    expect(new Date(updated.dueDate).getTime()).toBe(dueTime + 30 * 60_000);
    expect(updated.completed).toBe(false);
    // The alarm is re-armed at the skipped occurrence (clear then create).
    expect(fakeScheduler.cancel).toHaveBeenCalledWith('reminder-future-interval');
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith(
      'reminder-future-interval',
      new Date(dueTime + 30 * 60_000)
    );
  });

  it('advances a future daily occurrence one day keeping the clock time', async () => {
    const reminder = recurringReminderFactory.build({
      id: 'future-daily',
      text: 'Stand up',
      dueDate: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
      recurring: { frequency: 'daily' },
    });
    const dueDate = new Date(reminder.dueDate);
    const dueTime = dueDate.getTime();
    useReminderStore.setState({ reminders: [reminder] });

    await useReminderStore.getState().toggleReminder('future-daily');

    const updated = new Date(useReminderStore.getState().reminders[0].dueDate);
    expect(updated.getHours()).toBe(dueDate.getHours());
    expect(updated.getMinutes()).toBe(dueDate.getMinutes());
    // ~24h later; DST-safe bounds.
    expect(updated.getTime()).toBeGreaterThan(dueTime + 23 * 60 * 60_000);
    expect(updated.getTime()).toBeLessThan(dueTime + 25 * 60 * 60_000);
  });
});

describe('categorizeReminders with a paused reminder', () => {
  const pausedPastReminder = recurringReminderFactory.build({
    id: 'paused-2',
    text: 'Stretch',
    dueDate: new Date(Date.now() - 60_000).toISOString(),
    recurring: { frequency: 'interval', intervalMinutes: 30 },
    paused: true,
  });

  it('places a paused reminder with a past due date in upcoming, not overdue', async () => {
    getRemindersMock.mockResolvedValue([pausedPastReminder]);

    await useReminderStore.getState().initialize();

    const { upcomingReminders, overdueReminders } = useReminderStore.getState();
    expect(upcomingReminders).toHaveLength(1);
    expect(upcomingReminders[0].id).toBe('paused-2');
    expect(overdueReminders).toHaveLength(0);
  });

  it('ranks a paused reminder after active ones despite an earlier due date', async () => {
    const activeUpcoming = recurringReminderFactory.build({
      id: 'active-1',
      text: 'Move',
      dueDate: new Date(Date.now() + 30 * 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    getRemindersMock.mockResolvedValue([pausedPastReminder, activeUpcoming]);

    await useReminderStore.getState().initialize();

    const { upcomingReminders } = useReminderStore.getState();
    expect(upcomingReminders.map((r) => r.id)).toEqual(['active-1', 'paused-2']);
  });
});

describe.each([
  ['is refused', () => setRemindersMock.mockResolvedValue(storageFailure('quota exceeded'))],
  ['throws', () => setRemindersMock.mockRejectedValue(new Error('Storage error'))],
])('a save that %s', (_how, failSaves) => {
  const store = () => useReminderStore.getState();

  beforeEach(() => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    useReminderStore.setState({ reminders: [reminderFactory.build({ id: 'r1' })] });
    failSaves();
  });

  it.each([
    ['adding', () => store().addReminder('Water plants', new Date(Date.now() + 60_000))],
    ['editing', () => store().updateReminder('r1', { text: 'Water plants' })],
    ['ticking', () => store().toggleReminder('r1')],
    ['deleting', () => store().deleteReminder('r1')],
    ['snoozing', () => store().snoozeReminder('r1', 5)],
  ])('while %s says so without marking the list as failed to load', async (_action, save) => {
    await save();

    expect(toastError).toHaveBeenCalled();
    expect(store().error).toBeNull();
  });
});

describe('updateReminder dropping recurrence', () => {
  it('clears the paused flag and re-arms when a paused recurring reminder becomes a one-off', async () => {
    const paused = recurringReminderFactory.build({
      id: 'r-edit',
      text: 'Move',
      dueDate: new Date(Date.now() + 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
      paused: true,
    });
    useReminderStore.setState({ reminders: [paused] });

    await useReminderStore.getState().updateReminder('r-edit', {
      dueDate: new Date(Date.now() + 3_600_000).toISOString(),
      recurring: undefined,
      paused: undefined,
    });

    const updated = useReminderStore.getState().reminders[0];
    expect(updated.recurring).toBeUndefined();
    expect(updated.paused).toBeFalsy();
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith('reminder-r-edit', expect.any(Date));
  });
});

describe('initialize with a paused reminder', () => {
  it('skips paused reminders: no advance, no alarm', async () => {
    const pastDueDate = new Date(Date.now() - 60_000).toISOString();
    const pausedPast = recurringReminderFactory.build({
      id: 'paused-init',
      text: 'Move',
      dueDate: pastDueDate,
      recurring: { frequency: 'interval', intervalMinutes: 30 },
      paused: true,
    });
    getRemindersMock.mockResolvedValue([pausedPast]);

    await useReminderStore.getState().initialize();

    const reminder = useReminderStore.getState().reminders[0];
    expect(reminder.paused).toBe(true);
    // Frozen: a paused reminder must not auto-advance on init.
    expect(reminder.dueDate).toBe(pastDueDate);
    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalledWith(
      'reminder-paused-init',
      expect.any(Date)
    );
  });
});

describe('updateReminder keeping recurrence', () => {
  it('keeps paused when only the text is edited', async () => {
    const paused = recurringReminderFactory.build({
      id: 'r-keep',
      text: 'Move',
      dueDate: new Date(Date.now() + 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
      paused: true,
    });
    useReminderStore.setState({ reminders: [paused] });

    await useReminderStore.getState().updateReminder('r-keep', { text: 'New text' });

    const updated = useReminderStore.getState().reminders[0];
    expect(updated.paused).toBe(true);
    expect(updated.recurring).toBeDefined();
  });
});

describe('answering a reminder from the panel clears its in-app card', () => {
  const due = reminderFactory.build({ id: 'r1', completed: false, notified: true });

  beforeEach(() => {
    storageAheadOfStore([due], [due]);
    setRemindersMock.mockResolvedValue({ success: true });
  });

  it('when marked done', async () => {
    await useReminderStore.getState().toggleReminder('r1');

    expect(removePrompt).toHaveBeenCalledWith('r1');
  });

  it('when snoozed', async () => {
    await useReminderStore.getState().snoozeReminder('r1', 5);

    expect(removePrompt).toHaveBeenCalledWith('r1');
  });

  it('when deleted', async () => {
    await useReminderStore.getState().deleteReminder('r1');

    expect(removePrompt).toHaveBeenCalledWith('r1');
  });

  it('not when the answer failed to save', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    setRemindersMock.mockResolvedValue({
      success: false,
      error: { type: 'quota_exceeded', message: 'full' },
    });

    await useReminderStore.getState().snoozeReminder('r1', 5);

    expect(removePrompt).not.toHaveBeenCalled();
  });
});

describe('fireDueReminders', () => {
  it('marks past-due active reminders as notified while leaving future ones untouched', async () => {
    const due = reminderFactory.build({
      id: 'due-1',
      text: 'Stand up',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      notified: false,
    });
    const future = reminderFactory.build({
      id: 'future-1',
      text: 'Later',
      dueDate: new Date(Date.now() + 60 * 60_000).toISOString(),
      notified: false,
    });
    useReminderStore.setState({ reminders: [due, future] });

    await useReminderStore.getState().fireDueReminders();

    const { reminders } = useReminderStore.getState();
    const updatedDue = reminders.find((r) => r.id === 'due-1');
    const updatedFuture = reminders.find((r) => r.id === 'future-1');
    expect(updatedDue?.notified).toBe(true);
    expect(updatedFuture?.notified).toBe(false);
  });

  it('leaves already-notified and paused past-due reminders untouched (no re-fire)', async () => {
    const alreadyNotified = reminderFactory.build({
      id: 'notified-past',
      text: 'Submit timesheet',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      notified: true,
    });
    const pausedPastDue = recurringReminderFactory.build({
      id: 'paused-past',
      text: 'Move',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
      paused: true,
    });
    useReminderStore.setState({ reminders: [alreadyNotified, pausedPastDue] });

    await useReminderStore.getState().fireDueReminders();

    const { reminders } = useReminderStore.getState();
    const notified = reminders.find((r) => r.id === 'notified-past');
    const paused = reminders.find((r) => r.id === 'paused-past');
    // Only notified:false && !paused && !completed && due flips — these are skipped.
    expect(notified?.notified).toBe(true);
    expect(paused?.notified).not.toBe(true);
    expect(paused?.paused).toBe(true);
    // Nothing was due to fire, so no persistence write happened.
    expect(setRemindersMock).not.toHaveBeenCalled();
  });

  // `notified` is already persisted by the time these are announced, so a collapsed duplicate is
  // a reminder the user is never told about at all.
  it('raises the in-app card for both of two due reminders that share the same text', async () => {
    const due = (id: string) =>
      reminderFactory.build({
        id,
        text: 'Stretch',
        dueDate: new Date(Date.now() - 60_000).toISOString(),
        notified: false,
      });
    useReminderStore.setState({ reminders: [due('a'), due('b')] });

    await useReminderStore.getState().fireDueReminders();

    expect(addPrompt.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
    expect(toastWarning).not.toHaveBeenCalled();
  });

  // The worker can fire the same missed wake while this sweep runs, and its prompt is the newer.
  it('never replaces a prompt a fire already raised', async () => {
    const due = reminderFactory.build({
      id: 'due-1',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      notified: false,
    });
    useReminderStore.setState({ reminders: [due] });

    await useReminderStore.getState().fireDueReminders();

    expect(addPrompt).toHaveBeenCalledWith('due-1', due.dueDate, {
      keepFiredSince: expect.any(Date),
      scheduledFor: due.dueDate,
    });
  });

  it('falls back to a toast for a reminder whose card could not be raised', async () => {
    addPrompt.mockResolvedValueOnce(false);
    useReminderStore.setState({
      reminders: [
        reminderFactory.build({
          id: 'due-1',
          text: 'Stretch',
          dueDate: new Date(Date.now() - 60_000).toISOString(),
          notified: false,
        }),
      ],
    });

    await useReminderStore.getState().fireDueReminders();

    expect(toastWarning).toHaveBeenCalledWith('Reminder: Stretch');
  });

  // The shipped default log level is 'error', so an info line leaves a reminder that fired but
  // never reached the user with no trace at all.
  it('records the sweep at a level the shipped log level keeps', async () => {
    const due = reminderFactory.build({
      id: 'due-1',
      text: 'Stand up',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      notified: false,
    });
    useReminderStore.setState({ reminders: [due] });
    const logged = vi.spyOn(logger, 'error').mockImplementation(() => {});

    await useReminderStore.getState().fireDueReminders();

    expect(logged).toHaveBeenCalledWith('Fired due reminders', { count: 1 });
  });

  describe('raising the OS notification from the page', () => {
    const notifier = fakeNotifier();
    const DUE_TEXT = 'Stand up';

    beforeEach(() => {
      configurePlatform({ scheduler: fakeScheduler, notifier });
      useReminderStore.setState({
        reminders: [
          reminderFactory.build({
            id: 'due-1',
            text: DUE_TEXT,
            dueDate: new Date(Date.now() - 60_000).toISOString(),
            notified: false,
          }),
        ],
      });
    });

    it('notifies a due reminder', async () => {
      await useReminderStore.getState().fireDueReminders();

      expect(notifier.notify).toHaveBeenCalledWith(
        reminderNotification('reminder-due-1', DUE_TEXT)
      );
    });

    it('notifies whatever the session notification switch says', async () => {
      getSettingsMock.mockResolvedValue({ ...DEFAULT_SETTINGS, enableNotifications: false });

      await useReminderStore.getState().fireDueReminders();

      expect(notifier.notify).toHaveBeenCalledTimes(1);
    });

    it('leaves delivery to a background host', async () => {
      configurePlatform({ scheduler: { ...fakeScheduler, deliversInBackground: true }, notifier });

      await useReminderStore.getState().fireDueReminders();

      expect(notifier.notify).not.toHaveBeenCalled();
      expect(getSettingsMock).not.toHaveBeenCalled();
    });

    // `notified` is persisted before the cards, so every due reminder must reach the user even
    // when the notifier is unusable — the card is the delivery nothing fallible may precede.
    it('raises a card for every due reminder before anything that can fail', async () => {
      resetPlatform();
      configurePlatform({ scheduler: fakeScheduler });
      useReminderStore.setState({
        reminders: [
          reminderFactory.build({
            id: 'due-1',
            dueDate: new Date(Date.now() - 60_000).toISOString(),
            notified: false,
          }),
          reminderFactory.build({
            id: 'due-2',
            dueDate: new Date(Date.now() - 30_000).toISOString(),
            notified: false,
          }),
        ],
      });
      const errorLog = vi.spyOn(logger, 'error').mockImplementation(() => {});

      await useReminderStore.getState().fireDueReminders();

      expect(addPrompt).toHaveBeenCalledTimes(2);
      expect(errorLog).toHaveBeenCalledWith('Error firing due reminders', expect.anything());
    });
  });
});

describe('addReminder with an interval recurrence', () => {
  it('schedules the alarm at the reminder due date', async () => {
    const dueDate = new Date(Date.now() + 60_000);

    await useReminderStore.getState().addReminder('Move', dueDate, {
      frequency: 'interval',
      intervalMinutes: 30,
    });

    const id = useReminderStore.getState().reminders[0].id;
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith(
      `reminder-${id}`,
      new Date(dueDate.getTime())
    );
  });
});

describe('snoozeReminder', () => {
  it('reschedules an overdue reminder to N minutes from now, not from its past due date', async () => {
    const overdue = reminderFactory.build({
      id: 'snooze-1',
      text: 'Submit report',
      dueDate: new Date(Date.now() - 90 * 60_000).toISOString(), // 90 min overdue
      notified: true,
    });
    useReminderStore.setState({ reminders: [overdue] });

    const before = Date.now();
    await useReminderStore.getState().snoozeReminder('snooze-1', 5);

    const updated = useReminderStore.getState().reminders[0];
    const newDue = new Date(updated.dueDate).getTime();
    // Snoozed to ~now + 5 min (future), not 85 min still in the past; notified cleared.
    expect(newDue).toBeGreaterThanOrEqual(before + 5 * 60_000);
    expect(newDue).toBeLessThanOrEqual(Date.now() + 5 * 60_000 + 1000);
    expect(updated.notified).toBe(false);
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith('reminder-snooze-1', new Date(newDue));
  });
});

describe('toggleReminder on an active overdue recurring reminder', () => {
  it('restarts the cadence from now (not pastDueDate + interval) and re-arms the alarm', async () => {
    const pastDueDate = new Date(Date.now() - 90 * 60_000).toISOString(); // 90 min overdue
    const overdue = recurringReminderFactory.build({
      id: 'overdue-interval',
      text: 'Move',
      dueDate: pastDueDate,
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    useReminderStore.setState({ reminders: [overdue] });

    const before = Date.now();
    await useReminderStore.getState().toggleReminder('overdue-interval');
    const after = Date.now();

    const updated = useReminderStore.getState().reminders[0];
    const newDue = new Date(updated.dueDate).getTime();
    // Restart anchors to NOW + interval, not to the stale past dueDate + interval.
    expect(newDue).toBeGreaterThanOrEqual(before + 30 * 60_000);
    expect(newDue).toBeLessThanOrEqual(after + 30 * 60_000);
    expect(updated.completed).toBe(false);
    expect(fakeScheduler.cancel).toHaveBeenCalledWith('reminder-overdue-interval');
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith(
      'reminder-overdue-interval',
      new Date(newDue)
    );
  });
});

describe('toggleReminder on a non-recurring reminder', () => {
  it('completes then uncompletes, tracking and clearing completedAt and the alarm', async () => {
    const oneOff = reminderFactory.build({
      id: 'one-off',
      text: 'Submit form',
      dueDate: new Date(Date.now() + 60 * 60_000).toISOString(),
    });
    useReminderStore.setState({ reminders: [oneOff] });

    await useReminderStore.getState().toggleReminder('one-off');

    const completed = useReminderStore.getState().reminders[0];
    expect(completed.completed).toBe(true);
    expect(typeof completed.completedAt).toBe('string');
    expect(fakeScheduler.cancel).toHaveBeenCalledWith('reminder-one-off');

    await useReminderStore.getState().toggleReminder('one-off');

    const reopened = useReminderStore.getState().reminders[0];
    expect(reopened.completed).toBe(false);
    expect(reopened.completedAt).toBeUndefined();
  });
});

describe('write failures', () => {
  beforeEach(() => {
    setRemindersMock.mockResolvedValue({
      success: false,
      error: {
        type: 'quota_exceeded',
        message: 'quota',
        key: 'reminders',
        area: 'local',
      },
    });
  });

  it('toggleReminder leaves state, alarm, and success toast untouched on a failed write', async () => {
    const reminder = reminderFactory.build({
      id: 'wf-toggle',
      text: 'Drink water',
      dueDate: new Date(Date.now() + 60 * 60_000).toISOString(),
      completed: false,
    });
    const originalDueDate = reminder.dueDate;
    useReminderStore.setState({ reminders: [reminder] });

    await useReminderStore.getState().toggleReminder('wf-toggle');

    const after = useReminderStore.getState().reminders[0];
    // In-memory state must be unchanged — the UI must not lie about a write that failed.
    expect(after.completed).toBe(false);
    expect(after.dueDate).toBe(originalDueDate);
    expect(toastError).toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
  });

  it('addReminder returns false and shows an error toast on a failed write', async () => {
    const result = await useReminderStore
      .getState()
      .addReminder('New reminder', new Date(Date.now() + 60_000));

    expect(result).toBe(false);
    expect(toastError).toHaveBeenCalled();
    // Nothing committed to state.
    expect(useReminderStore.getState().reminders).toHaveLength(0);
  });
});

describe('alarm scheduling failures', () => {
  it('keeps the snooze saved and warns distinctly when arming the alarm throws', async () => {
    const overdue = reminderFactory.build({
      id: 'arm-fail',
      text: 'Submit report',
      dueDate: new Date(Date.now() - 90 * 60_000).toISOString(),
      notified: true,
    });
    useReminderStore.setState({ reminders: [overdue] });
    fakeScheduler.scheduleAt.mockRejectedValueOnce(new Error('MAX_SUSTAINED_ALARMS'));

    const before = Date.now();
    await useReminderStore.getState().snoozeReminder('arm-fail', 5);

    const updated = useReminderStore.getState().reminders[0];
    // The data write + state commit stand: the reminder was rescheduled into the future.
    expect(new Date(updated.dueDate).getTime()).toBeGreaterThanOrEqual(before + 5 * 60_000);
    expect(updated.notified).toBe(false);
    // Distinct warning, not the generic save error.
    expect(toastWarning).toHaveBeenCalledWith(
      "Reminder saved, but we couldn't schedule its alert."
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it('keeps the added reminder and warns distinctly when arming the alarm throws', async () => {
    fakeScheduler.scheduleAt.mockRejectedValueOnce(new Error('MAX_SUSTAINED_ALARMS'));

    const result = await useReminderStore
      .getState()
      .addReminder('New reminder', new Date(Date.now() + 60_000));

    // Add still succeeds — the reminder is saved despite the scheduling throw.
    expect(result).toBe(true);
    expect(useReminderStore.getState().reminders).toHaveLength(1);
    expect(toastWarning).toHaveBeenCalledWith(
      "Reminder saved, but we couldn't schedule its alert."
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it('still removes the reminder and stays silent when clearing the alarm throws', async () => {
    const reminder = reminderFactory.build({
      id: 'clear-fail',
      text: 'Drink water',
      dueDate: new Date(Date.now() + 60 * 60_000).toISOString(),
    });
    useReminderStore.setState({ reminders: [reminder] });
    fakeScheduler.cancel.mockRejectedValueOnce(new Error('alarm gone'));

    await useReminderStore.getState().deleteReminder('clear-fail');

    // Deletion stands; a clear failure only logs — no user-facing toast.
    expect(useReminderStore.getState().reminders).toHaveLength(0);
    expect(toastError).not.toHaveBeenCalled();
    expect(toastWarning).not.toHaveBeenCalled();
  });
});

describe('sync sink wiring', () => {
  const markMutated = vi.fn();
  const markDeleted = vi.fn();
  const fakeSink: SyncMutationSink = { markMutated, markDeleted };

  beforeEach(() => {
    markMutated.mockClear();
    markDeleted.mockClear();
    configurePlatform({ syncSink: fakeSink });
  });

  afterEach(() => {
    configurePlatform({ syncSink: null });
  });

  it('notifies markMutated with the new reminder id after addReminder persists', async () => {
    await useReminderStore.getState().addReminder('Drink water', new Date(Date.now() + 60_000));

    const created = useReminderStore.getState().reminders[0];
    expect(markMutated).toHaveBeenCalledWith('reminders', created.id);
  });

  // Marking a gone id dirty makes the next push seal a tombstone this device never authored.
  // One writer per test: snoozeReminder commits the empty fresh list, so a second action in the
  // same test bails on its own pre-check and never reaches the guard under examination.
  const deletedBeforeTheWrite = (): void => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    useReminderStore.setState({
      reminders: [recurringReminderFactory.build({ id: 'gone', recurring, paused: false })],
    });
    getRemindersMock.mockResolvedValue([]);
  };

  it('snoozeReminder does not mark a reminder the pull deleted dirty', async () => {
    deletedBeforeTheWrite();

    await useReminderStore.getState().snoozeReminder('gone', 5);

    expect(markMutated).not.toHaveBeenCalled();
  });

  it('setReminderPaused does not mark a reminder the pull deleted dirty', async () => {
    deletedBeforeTheWrite();

    await useReminderStore.getState().setReminderPaused('gone', true);

    expect(markMutated).not.toHaveBeenCalled();
  });

  it('notifies markDeleted with the reminder id after deleteReminder persists', async () => {
    const reminder = reminderFactory.build();
    useReminderStore.setState({ reminders: [reminder] });

    await useReminderStore.getState().deleteReminder(reminder.id);

    expect(markDeleted).toHaveBeenCalledWith('reminders', reminder.id);
  });
});

describe('converging on reminders written elsewhere', () => {
  const markMutated = vi.fn();
  const markMutatedBulk = vi.fn();
  const markDeleted = vi.fn();
  const fakeSink: SyncMutationSink = { markMutated, markMutatedBulk, markDeleted };

  const mine = reminderFactory.build({ text: 'mine' });
  const theirs = reminderFactory.build({ text: 'pulled from the other device' });
  const day = { id: 'h1:2026-10-05', reminderId: 'h1', date: '2026-10-05', count: 1 };

  function historyEachTimeLoaded(): HabitDay[][] {
    const seen: HabitDay[][] = [];
    onTestFinished(
      useReminderStore.subscribe((state, previous) => {
        if (previous.isLoading && !state.isLoading) {
          seen.push(state.habitHistory);
        }
      })
    );
    return seen;
  }

  async function initializeObserving(): Promise<ReturnType<typeof fakeObservableStore>> {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store, syncSink: fakeSink });
    getRemindersMock.mockResolvedValue([mine]);
    await useReminderStore.getState().initialize();
    return fake;
  }

  beforeEach(() => {
    // vitest's restoreMocks resets spies, not vi.fn()s — a leftover warn would satisfy the next
    // test's waitFor before it has done anything.
    toastWarning.mockClear();
  });

  // Not just the sink: the observer is module-scoped, so a fake left registered keeps it
  // subscribed to a dead backend for any describe added after this one.
  afterEach(() => {
    resetPlatform();
  });

  it('adopts a reminder the sync engine wrote straight to storage', async () => {
    const fake = await initializeObserving();
    getRemindersMock.mockResolvedValue([mine, theirs]);

    fake.emit(['reminders']);

    await vi.waitFor(() =>
      expect(useReminderStore.getState().reminders.map((reminder) => reminder.text)).toEqual([
        'mine',
        'pulled from the other device',
      ])
    );
  });

  it('recomputes the widget buckets, not only the full list', async () => {
    const fake = await initializeObserving();
    const upcoming = reminderFactory.build({
      text: 'pulled and upcoming',
      dueDate: new Date(Date.now() + 3_600_000).toISOString(),
      completed: false,
    });
    getRemindersMock.mockResolvedValue([mine, upcoming]);

    fake.emit(['reminders']);

    await vi.waitFor(() =>
      expect(useReminderStore.getState().upcomingReminders.map((each) => each.text)).toContain(
        'pulled and upcoming'
      )
    );
  });

  it('keeps the pulled reminder when the next local write rewrites the whole list', async () => {
    const fake = await initializeObserving();
    getRemindersMock.mockResolvedValue([mine, theirs]);
    fake.emit(['reminders']);
    await vi.waitFor(() => expect(useReminderStore.getState().reminders).toHaveLength(2));

    await useReminderStore.getState().addReminder('added here', new Date(Date.now() + 60_000));

    const persisted = setRemindersMock.mock.lastCall?.[0] ?? [];
    expect(persisted.map((reminder) => reminder.text)).toEqual([
      'mine',
      'pulled from the other device',
      'added here',
    ]);
  });

  it('does not report a pulled change back to the sync engine', async () => {
    const fake = await initializeObserving();
    getRemindersMock.mockResolvedValue([mine, theirs]);

    fake.emit(['reminders']);

    await vi.waitFor(() => expect(useReminderStore.getState().reminders).toHaveLength(2));
    expect(markMutated).not.toHaveBeenCalled();
    expect(markMutatedBulk).not.toHaveBeenCalled();
    expect(markDeleted).not.toHaveBeenCalled();
  });

  it('leaves the in-memory buckets alone when its own write is announced back', async () => {
    const fake = await initializeObserving();
    const before = useReminderStore.getState().upcomingReminders;
    const readsAfterInit = getRemindersMock.mock.calls.length;

    fake.emit(['reminders']);

    await vi.waitFor(() =>
      expect(getRemindersMock.mock.calls.length).toBeGreaterThan(readsAfterInit)
    );
    expect(useReminderStore.getState().upcomingReminders).toBe(before);
  });

  it('keeps the list it has when the re-read fails, and warns the view is stale', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    const fake = await initializeObserving();
    const before = useReminderStore.getState().reminders;
    getRemindersMock.mockRejectedValue(new Error('Could not read the stored reminders list'));

    fake.emit(['reminders']);

    await vi.waitFor(() =>
      expect(toastWarning).toHaveBeenCalledWith(expect.stringContaining('your reminders'))
    );
    expect(useReminderStore.getState().reminders).toBe(before);
    expect(useReminderStore.getState().error).toBeNull();
  });

  it('picks up a history-only change written elsewhere', async () => {
    const fake = await initializeObserving();
    getHabitHistoryMock.mockResolvedValue([day]);

    fake.emit([STORAGE_KEYS.HABIT_HISTORY]);

    await vi.waitFor(() => expect(useReminderStore.getState().habitHistory).toEqual([day]));
  });

  it('still adopts pulled reminders when the habit history cannot be read, keeping the history it has', async () => {
    const logError = vi.spyOn(logger, 'error').mockImplementation(() => {});
    getHabitHistoryMock.mockResolvedValue([day]);
    const fake = await initializeObserving();
    getHabitHistoryMock.mockRejectedValue(new Error('Could not read the stored habit history'));
    getRemindersMock.mockResolvedValue([mine, theirs]);

    fake.emit([STORAGE_KEYS.REMINDERS, STORAGE_KEYS.HABIT_HISTORY]);

    await vi.waitFor(() => expect(useReminderStore.getState().reminders).toHaveLength(2));
    expect(useReminderStore.getState().habitHistory).toEqual([day]);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('habit history'),
      expect.any(Error)
    );
    expect(toastWarning).not.toHaveBeenCalled();
  });

  it('has the habit history in place when reminders first finish loading', async () => {
    getHabitHistoryMock.mockResolvedValue([day]);
    const historyWhenLoaded = historyEachTimeLoaded();

    await initializeObserving();

    expect(historyWhenLoaded).toEqual([[day]]);
  });

  it('keeps a history the observer committed while it was still loading', async () => {
    const newer = { ...day, count: 2 };
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store, syncSink: fakeSink });
    const launchRead = deferred<Reminder[]>();
    getRemindersMock.mockReturnValueOnce(launchRead.promise).mockResolvedValue([mine]);
    getHabitHistoryMock.mockResolvedValueOnce([day]).mockResolvedValue([newer]);
    const historyWhenLoaded = historyEachTimeLoaded();

    const loaded = useReminderStore.getState().initialize();
    fake.emit([STORAGE_KEYS.HABIT_HISTORY]);
    await vi.waitFor(() => expect(useReminderStore.getState().habitHistory).toEqual([newer]));
    launchRead.release([mine]);
    await loaded;

    expect(historyWhenLoaded).toEqual([[newer]]);
  });

  it('keeps its own read over an older one the observer committed while it reloaded', async () => {
    const older = { ...day, count: 0 };
    const fake = await initializeObserving();
    const observerRead = deferred<HabitDay[]>();
    getHabitHistoryMock.mockReturnValueOnce(observerRead.promise);
    const readsBeforePull = getHabitHistoryMock.mock.calls.length;
    fake.emit([STORAGE_KEYS.HABIT_HISTORY]);
    await vi.waitFor(() =>
      expect(getHabitHistoryMock.mock.calls.length).toBeGreaterThan(readsBeforePull)
    );
    const launchRead = deferred<Reminder[]>();
    getRemindersMock.mockReturnValueOnce(launchRead.promise);
    getHabitHistoryMock.mockResolvedValue([day]);
    const historyWhenLoaded = historyEachTimeLoaded();

    const reloaded = useReminderStore.getState().initialize();
    observerRead.release([older]);
    await vi.waitFor(() => expect(useReminderStore.getState().habitHistory).toEqual([older]));
    launchRead.release([mine]);
    await reloaded;

    expect(historyWhenLoaded).toEqual([[day]]);
  });

  it('loads reminders with an empty history when the habit history cannot be read at launch', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    getHabitHistoryMock.mockRejectedValue(new Error('Could not read the stored habit history'));

    await initializeObserving();

    expect(useReminderStore.getState().reminders).toEqual([mine]);
    expect(useReminderStore.getState().habitHistory).toEqual([]);
    expect(useReminderStore.getState().error).toBeNull();
  });

  it('keeps the history it has when a reload cannot read it', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    getHabitHistoryMock.mockResolvedValue([day]);
    await initializeObserving();
    getHabitHistoryMock.mockRejectedValue(new Error('Could not read the stored habit history'));
    const historyWhenLoaded = historyEachTimeLoaded();

    await useReminderStore.getState().initialize();

    expect(historyWhenLoaded).toEqual([[day]]);
  });

  // ReminderWidget chains fireDueReminders off initialize(), and that rewrites the whole array
  // from the in-memory copy — without the awaited reconcile it writes the pre-pull one.
  it('picks up a pull that landed while it was still loading', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store, syncSink: fakeSink });
    getRemindersMock.mockResolvedValue([mine]);
    const loaded = useReminderStore.getState().initialize();
    getRemindersMock.mockResolvedValue([mine, theirs]);
    await loaded;

    expect(useReminderStore.getState().reminders).toHaveLength(2);
  });
});

// Storage holds a reminder the store has not seen — a pull that landed while this action was
// waiting on the lock. Each writer must merge into it, and derive from it, not from `get()`.
describe('writers read storage, not their own snapshot', () => {
  const pulled = () => reminderFactory.build({ id: 'pulled', text: 'from another device' });

  it('addReminder keeps it', async () => {
    const incoming = pulled();
    storageAheadOfStore([], [incoming]);

    await useReminderStore.getState().addReminder('Stretch', new Date(Date.now() + 60_000));

    expect(persistedIds()).toContain(incoming.id);
  });

  it('deleteReminder keeps it', async () => {
    const mine = reminderFactory.build({ id: 'mine' });
    const incoming = pulled();
    storageAheadOfStore([mine], [mine, incoming]);

    await useReminderStore.getState().deleteReminder('mine');

    expect(persistedIds()).toEqual([incoming.id]);
  });

  it('fireDueReminders keeps it', async () => {
    const due = reminderFactory.build({
      id: 'due',
      notified: false,
      dueDate: new Date(Date.now() - 60_000).toISOString(),
    });
    const incoming = pulled();
    storageAheadOfStore([due], [due, incoming]);

    await useReminderStore.getState().fireDueReminders();

    expect(persistedIds()).toContain(incoming.id);
  });

  // Only a snooze or an advance clears `notified`, so stamping it on a reminder a pull just
  // snoozed silences that occurrence for good.
  it('fireDueReminders leaves a reminder the pull already snoozed alone', async () => {
    const stale = reminderFactory.build({
      id: 'snoozed',
      notified: false,
      dueDate: new Date(Date.now() - 60_000).toISOString(),
    });
    const snoozed = { ...stale, dueDate: new Date(Date.now() + 60 * 60_000).toISOString() };
    storageAheadOfStore([stale], [snoozed]);

    await useReminderStore.getState().fireDueReminders();

    expect(setRemindersMock).not.toHaveBeenCalled();
  });

  // initialize's auto-advance had no coverage at all: disabling the whole branch kept the suite
  // green, so the happy path is pinned here alongside the race.
  it('initialize advances an overdue recurring reminder and arms its next occurrence', async () => {
    const overdue = recurringReminderFactory.build({
      id: 'overdue',
      dueDate: new Date(Date.now() - 60 * 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
      paused: false,
      completed: false,
    });
    getRemindersMock.mockResolvedValue([overdue]);
    const before = Date.now();

    await useReminderStore.getState().initialize();

    // The persisted list, not the final state: initialize ends with a reconcile that re-reads,
    // and the mocked setReminders does not feed getReminders.
    const written = setRemindersMock.mock.calls[0][0] as Reminder[];
    expect(new Date(written[0].dueDate).getTime()).toBeGreaterThan(before);
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith('reminder-overdue', expect.any(Date));
  });

  it('initialize advances the pulled version, not the one it first read', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const stale = recurringReminderFactory.build({
      id: 'overdue',
      text: 'Move',
      dueDate: new Date(Date.now() - 60 * 60_000).toISOString(),
      recurring,
      paused: false,
      completed: false,
    });
    getRemindersMock.mockResolvedValueOnce([stale]);
    getRemindersMock.mockResolvedValue([{ ...stale, text: 'Move around' }]);

    await useReminderStore.getState().initialize();

    const written = setRemindersMock.mock.calls[0][0] as Reminder[];
    expect(written[0].text).toBe('Move around');
  });

  // Branching from the snapshot would complete a series a pull had just made recurring.
  it('toggleReminder advances a reminder the pull turned recurring', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const oneOff = reminderFactory.build({ id: 'r', completed: false });
    storageAheadOfStore([oneOff], [{ ...oneOff, recurring }]);

    await useReminderStore.getState().toggleReminder('r');

    const written = setRemindersMock.mock.calls[0][0] as Reminder[];
    expect(written[0].completed).toBe(false);
    expect(toastSuccess).toHaveBeenCalledWith('Recurring reminder advanced to next occurrence');
  });

  // The mirror case: the snapshot says recurring, the fresh entity is a one-off. Completing it
  // is right; silently writing nothing while still cancelling its alarm is not.
  it('toggleReminder completes a reminder the pull turned into a one-off', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const stale = recurringReminderFactory.build({ id: 'r', recurring, completed: false });
    const { recurring: _dropped, ...oneOff } = stale;
    storageAheadOfStore([stale], [oneOff as Reminder]);

    await useReminderStore.getState().toggleReminder('r');

    const written = setRemindersMock.mock.calls[0][0] as Reminder[];
    expect(written[0].completed).toBe(true);
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('toggleReminder touches no alarm when the pull deleted it', async () => {
    const mine = reminderFactory.build({ id: 'gone', completed: false });
    storageAheadOfStore([mine], []);

    await useReminderStore.getState().toggleReminder('gone');

    expect(fakeScheduler.cancel).not.toHaveBeenCalled();
    expect(toastWarning).toHaveBeenCalledWith('This reminder no longer exists');
  });

  // Committing here would also announce the write to the sync engine, which never happened.
  it('toggleReminder commits nothing when the pull deleted it', async () => {
    const mine = reminderFactory.build({ id: 'gone', completed: false });
    storageAheadOfStore([mine], []);

    await useReminderStore.getState().toggleReminder('gone');

    expect(useReminderStore.getState().reminders).toEqual([mine]);
  });

  // Cancelling the alarm of a reminder the pull turned into a one-off leaves storage saying
  // active while nothing will ever fire it.
  it('setReminderPaused touches no alarm when the pull dropped recurrence', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const stale = recurringReminderFactory.build({ id: 'r', recurring, paused: false });
    const { recurring: _dropped, ...oneOff } = stale;
    storageAheadOfStore([stale], [oneOff as Reminder]);

    await useReminderStore.getState().setReminderPaused('r', true);

    expect(fakeScheduler.cancel).not.toHaveBeenCalled();
  });

  it('snoozeReminder arms no alarm when the pull deleted it', async () => {
    const mine = reminderFactory.build({ id: 'gone' });
    storageAheadOfStore([mine], []);

    await useReminderStore.getState().snoozeReminder('gone', 5);

    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
  });

  // EditReminderForm closes on `true`, so reporting success here loses the edit silently.
  it('updateReminder reports failure when the pull deleted it', async () => {
    const mine = reminderFactory.build({ id: 'gone', text: 'Stretch' });
    storageAheadOfStore([mine], []);

    const ok = await useReminderStore.getState().updateReminder('gone', { text: 'Stretch legs' });

    expect(ok).toBe(false);
    expect(toastWarning).toHaveBeenCalledWith('This reminder no longer exists');
  });

  // Editing only the due date must not wake a reminder the user paused.
  it('updateReminder arms no alarm for a paused reminder', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const paused = recurringReminderFactory.build({ id: 'r', recurring, paused: true });
    useReminderStore.setState({ reminders: [paused] });

    await useReminderStore
      .getState()
      .updateReminder('r', { dueDate: new Date(Date.now() + 60_000).toISOString() });

    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
  });

  it('snoozeReminder says so when the pull deleted it', async () => {
    storageAheadOfStore([reminderFactory.build({ id: 'gone' })], []);

    await useReminderStore.getState().snoozeReminder('gone', 5);

    expect(toastWarning).toHaveBeenCalledWith('This reminder no longer exists');
  });

  // Arming here resurrects a wake on a reminder the user explicitly paused.
  it('snoozeReminder arms no alarm when the pull paused it', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const active = recurringReminderFactory.build({ id: 'r', recurring, paused: false });
    storageAheadOfStore([active], [{ ...active, paused: true }]);

    await useReminderStore.getState().snoozeReminder('r', 5);

    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
  });

  // Pausing must not touch dueDate; the snapshot's copy predates the pull's advance.
  it('setReminderPaused does not revert a dueDate the pull advanced', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const stale = recurringReminderFactory.build({ id: 'r', recurring, paused: false });
    const advanced = { ...stale, dueDate: new Date(Date.now() + 30 * 60_000).toISOString() };
    storageAheadOfStore([stale], [advanced]);

    await useReminderStore.getState().setReminderPaused('r', true);

    const written = setRemindersMock.mock.calls[0][0] as Reminder[];
    expect(written[0].dueDate).toBe(advanced.dueDate);
    expect(written[0].paused).toBe(true);
  });

  // The advanced entity is spread from the fresh read, so a rename the pull brought survives.
  it('toggleReminder advances the pulled version of a recurring reminder', async () => {
    const recurring = { frequency: 'interval' as const, intervalMinutes: 30 };
    const stale = recurringReminderFactory.build({ id: 'r', text: 'Stretch', recurring });
    const renamed = { ...stale, text: 'Stretch legs' };
    storageAheadOfStore([stale], [renamed]);

    await useReminderStore.getState().toggleReminder('r');

    const written = setRemindersMock.mock.calls[0][0] as Reminder[];
    expect(written[0].text).toBe('Stretch legs');
  });
});

describe('reminder activity log', () => {
  it('records the wake when a reminder is added', async () => {
    const due = new Date(Date.now() + 60 * 60_000);

    await useReminderStore.getState().addReminder('Stretch', due);

    expect(recordActivity).toHaveBeenCalledWith({
      event: 'armed',
      reminderId: expect.any(String),
      detail: `due ${due.toISOString()}`,
    });
  });

  it('records the cancelled wake when a reminder is deleted', async () => {
    useReminderStore.setState({ reminders: [reminderFactory.build({ id: 'gone' })] });

    await useReminderStore.getState().deleteReminder('gone');

    expect(recordActivity).toHaveBeenCalledWith({ event: 'cancelled', reminderId: 'gone' });
  });

  it('records each reminder the page announced with a card', async () => {
    const due = reminderFactory.build({
      id: 'due-1',
      text: 'Stand up',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
    });
    useReminderStore.setState({ reminders: [due] });

    await useReminderStore.getState().fireDueReminders();

    expect(recordActivity).toHaveBeenCalledWith({
      event: 'prompted',
      reminderId: 'due-1',
      text: 'Stand up',
    });
  });

  it('records an overdue recurring reminder the load advanced past', async () => {
    const overdue = recurringReminderFactory.build({
      id: 'overdue',
      text: 'Water',
      dueDate: new Date(Date.now() - 60 * 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    getRemindersMock.mockResolvedValue([overdue]);

    await useReminderStore.getState().initialize();

    const written = setRemindersMock.mock.calls[0][0] as Reminder[];
    expect(recordActivity).toHaveBeenCalledWith({
      event: 'advanced',
      reminderId: 'overdue',
      text: 'Water',
      detail: `to ${written[0].dueDate}`,
    });
  });

  it('records the startup reconcile where the host has to re-arm from storage', async () => {
    useHostScheduler(false);
    getRemindersMock.mockResolvedValue([reminderFactory.build({ id: 'r1' })]);

    await useReminderStore.getState().initialize();

    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith('reminder-r1', expect.any(Date));
    expect(recordActivity).toHaveBeenCalledWith({
      event: 'reconciled',
      detail: 're-armed 1 of 1 pending',
    });
  });

  it('records a failed cancel as failed', async () => {
    useReminderStore.setState({ reminders: [reminderFactory.build({ id: 'clear-fail' })] });
    fakeScheduler.cancel.mockRejectedValueOnce(new Error('alarm gone'));

    await useReminderStore.getState().deleteReminder('clear-fail');

    expect(recordActivity).toHaveBeenCalledWith({
      event: 'failed',
      reminderId: 'clear-fail',
      detail: 'cancel: alarm gone',
    });
  });

  it('records a failed arm as failed, never as armed', async () => {
    fakeScheduler.scheduleAt.mockRejectedValueOnce(new Error('MAX_SUSTAINED_ALARMS'));

    await useReminderStore.getState().addReminder('Stretch', new Date(Date.now() + 60_000));

    expect(recordActivity).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'armed' }));
    expect(recordActivity).toHaveBeenCalledWith({
      event: 'failed',
      reminderId: expect.any(String),
      detail: 'arm: MAX_SUSTAINED_ALARMS',
    });
  });
});

describe('re-arming on load', () => {
  const overdue = () =>
    recurringReminderFactory.build({
      id: 'overdue',
      dueDate: new Date(Date.now() - 60 * 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
  const upcoming = () =>
    recurringReminderFactory.build({
      id: 'upcoming',
      dueDate: new Date(Date.now() + 60 * 60_000).toISOString(),
      recurring: { frequency: 'daily' },
    });

  // Re-creating a wake that has just fired re-fires it; only a moved wake needs re-arming.
  it('moves the wake of an advanced reminder and leaves the other recurring ones alone', async () => {
    getRemindersMock.mockResolvedValue([overdue(), upcoming()]);

    await useReminderStore.getState().initialize();

    expect(fakeScheduler.cancel).toHaveBeenCalledWith('reminder-overdue');
    expect(fakeScheduler.scheduleAt).toHaveBeenCalledWith('reminder-overdue', expect.any(Date));
    expect(fakeScheduler.cancel).not.toHaveBeenCalledWith('reminder-upcoming');
    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalledWith(
      'reminder-upcoming',
      expect.any(Date)
    );
  });

  // Which reminders moved is decided inside the lock: a pull may have advanced one meanwhile.
  it('does not log or re-arm a reminder the locked read shows already advanced', async () => {
    const stale = overdue();
    const alreadyAdvanced = { ...stale, dueDate: new Date(Date.now() + 30 * 60_000).toISOString() };
    getRemindersMock.mockResolvedValueOnce([stale]).mockResolvedValue([alreadyAdvanced]);

    await useReminderStore.getState().initialize();

    expect(recordActivity).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'advanced' }));
    expect(fakeScheduler.cancel).not.toHaveBeenCalled();
    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
  });

  it('records an advance that did not persist', async () => {
    getRemindersMock.mockResolvedValue([overdue()]);
    setRemindersMock.mockResolvedValue({
      success: false,
      error: { type: 'quota_exceeded', message: 'full' },
    });
    vi.spyOn(logger, 'error').mockImplementation(() => {});

    await useReminderStore.getState().initialize();

    expect(recordActivity).toHaveBeenCalledWith({
      event: 'failed',
      detail: 'advance: not persisted',
    });
    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
  });

  it('does not reconcile where the host keeps its own wakes', async () => {
    useHostScheduler(true);
    getRemindersMock.mockResolvedValue([upcoming()]);

    await useReminderStore.getState().initialize();

    expect(fakeScheduler.scheduleAt).not.toHaveBeenCalled();
    expect(recordActivity).not.toHaveBeenCalledWith(
      expect.objectContaining({ event: 'reconciled' })
    );
  });

  it('warns when a wake could not be re-armed at launch', async () => {
    useHostScheduler(false);
    getRemindersMock.mockResolvedValue([upcoming()]);
    fakeScheduler.scheduleAt.mockRejectedValueOnce(new Error('timer refused'));
    vi.spyOn(logger, 'error').mockImplementation(() => {});

    await useReminderStore.getState().initialize();

    expect(toastWarning).toHaveBeenCalledWith("Some reminders couldn't be re-armed after launch.");
    expect(toastError).not.toHaveBeenCalled();
  });
});

describe('habit history', () => {
  it('records a panel tick on a habit, against the written copy', async () => {
    const habit = reminderFactory.build({
      id: 'h1',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    useReminderStore.setState({ reminders: [habit] });

    await useReminderStore.getState().toggleReminder('h1');

    const written = useReminderStore.getState().reminders[0];
    expect(recordTick).toHaveBeenCalledWith(written, expect.any(Date));
  });

  it('records a saved tick even when clearing the prompt fails', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    removePrompt.mockRejectedValueOnce(new Error('prompts unreadable'));
    const habit = reminderFactory.build({
      id: 'h1',
      dueDate: new Date(Date.now() - 60_000).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    useReminderStore.setState({ reminders: [habit] });

    await useReminderStore.getState().toggleReminder('h1');

    expect(recordTick).toHaveBeenCalledTimes(1);
  });

  it('records an early skip on a paused habit', async () => {
    const habit = reminderFactory.build({
      id: 'h1',
      dueDate: new Date(Date.now() + 10 * 60_000).toISOString(),
      paused: true,
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    useReminderStore.setState({ reminders: [habit] });

    await useReminderStore.getState().toggleReminder('h1');

    expect(recordTick).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'h1', paused: true }),
      expect.any(Date)
    );
  });

  it('records nothing when the write failed', async () => {
    setRemindersMock.mockResolvedValue({
      success: false,
      error: { type: 'quota_exceeded', message: 'quota', key: 'reminders', area: 'local' },
    });
    const habit = reminderFactory.build({
      id: 'h1',
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    useReminderStore.setState({ reminders: [habit] });

    await useReminderStore.getState().toggleReminder('h1');

    expect(recordTick).not.toHaveBeenCalled();
  });

  it('records nothing when a one-off is completed', async () => {
    useReminderStore.setState({ reminders: [reminderFactory.build({ id: 'r1' })] });

    await useReminderStore.getState().toggleReminder('r1');

    expect(recordTick).not.toHaveBeenCalled();
  });

  it('forgets a deleted reminder’s history', async () => {
    useReminderStore.setState({ reminders: [reminderFactory.build({ id: 'h1' })] });

    await useReminderStore.getState().deleteReminder('h1');

    expect(forget).toHaveBeenCalledWith('h1');
  });

  it('forgets a deleted reminder’s history even when clearing the prompt fails', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    removePrompt.mockRejectedValueOnce(new Error('prompts unreadable'));
    useReminderStore.setState({ reminders: [reminderFactory.build({ id: 'h1' })] });

    await useReminderStore.getState().deleteReminder('h1');

    expect(forget).toHaveBeenCalledWith('h1');
  });

  it('keeps a failed delete’s history', async () => {
    setRemindersMock.mockResolvedValue({
      success: false,
      error: { type: 'quota_exceeded', message: 'quota', key: 'reminders', area: 'local' },
    });
    useReminderStore.setState({ reminders: [reminderFactory.build({ id: 'h1' })] });

    await useReminderStore.getState().deleteReminder('h1');

    expect(forget).not.toHaveBeenCalled();
  });

  it('forgets a habit’s history when it becomes a scheduled reminder', async () => {
    useReminderStore.setState({
      reminders: [
        reminderFactory.build({
          id: 'h1',
          recurring: { frequency: 'interval', intervalMinutes: 30 },
        }),
      ],
    });

    await useReminderStore.getState().updateReminder('h1', { recurring: { frequency: 'daily' } });

    expect(forget).toHaveBeenCalledWith('h1');
  });

  it('forgets a habit’s history when its recurrence is dropped', async () => {
    useReminderStore.setState({
      reminders: [
        reminderFactory.build({
          id: 'h1',
          recurring: { frequency: 'interval', intervalMinutes: 30 },
        }),
      ],
    });

    await useReminderStore.getState().updateReminder('h1', { recurring: undefined });

    expect(forget).toHaveBeenCalledWith('h1');
  });

  it('keeps a habit’s history when only its interval changes', async () => {
    useReminderStore.setState({
      reminders: [
        reminderFactory.build({
          id: 'h1',
          recurring: { frequency: 'interval', intervalMinutes: 30 },
        }),
      ],
    });

    await useReminderStore
      .getState()
      .updateReminder('h1', { recurring: { frequency: 'interval', intervalMinutes: 60 } });

    expect(forget).not.toHaveBeenCalled();
  });

  it('keeps a habit’s history when an edit leaves its recurrence alone', async () => {
    useReminderStore.setState({
      reminders: [
        reminderFactory.build({
          id: 'h1',
          recurring: { frequency: 'interval', intervalMinutes: 30 },
        }),
      ],
    });

    await useReminderStore.getState().updateReminder('h1', { text: 'renamed' });

    expect(forget).not.toHaveBeenCalled();
  });

  it('keeps a habit’s history when the conversion did not land', async () => {
    setRemindersMock.mockResolvedValue({
      success: false,
      error: { type: 'quota_exceeded', message: 'quota', key: 'reminders', area: 'local' },
    });
    useReminderStore.setState({
      reminders: [
        reminderFactory.build({
          id: 'h1',
          recurring: { frequency: 'interval', intervalMinutes: 30 },
        }),
      ],
    });

    await useReminderStore.getState().updateReminder('h1', { recurring: { frequency: 'daily' } });

    expect(forget).not.toHaveBeenCalled();
  });

  it('sweeps expired habit days on launch', async () => {
    await useReminderStore.getState().initialize();

    expect(pruneExpired).toHaveBeenCalledWith(expect.any(Date));
  });
});
