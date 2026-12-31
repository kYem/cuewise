// @vitest-environment jsdom
import { configurePlatform, STORAGE_KEYS } from '@cuewise/shared';
import {
  getCollectionsRaw,
  getConceptCardsRaw,
  getHabitHistoryRaw,
  getQuickLinksRaw,
  getRemindersRaw,
  getSettings,
  setQuickLinksRaw,
  setRemindersRaw,
  setSettingsPatch,
} from '@cuewise/storage';
import {
  conceptCardFactory,
  recurringReminderFactory,
  reminderFactory,
} from '@cuewise/test-utils/factories';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COLLECTION, EMPTY_BACKUP, HABIT_DAY, quickLinks } from './__fixtures__/backup.fixtures';
import { readBackupExtras, restoreSection } from './backup';

// jsdom has no matchMedia, which applying the default 'auto' theme reads.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));

const scheduleAt = vi.fn(async () => {});

beforeEach(() => {
  scheduleAt.mockClear();
  configurePlatform({
    scheduler: {
      deliversInBackground: true,
      persistsAcrossRestarts: true,
      scheduleAt,
      cancel: async () => {},
    },
  });
});

describe('readBackupExtras', () => {
  it('holds the settings the user chose and none of the defaults', async () => {
    await setSettingsPatch({ theme: 'dark', note: 'Buy milk' });

    const { data } = await readBackupExtras();

    expect(data.settings).toEqual({ theme: 'dark', note: 'Buy milk' });
  });

  it('leaves out settings that belong to one device', async () => {
    await setSettingsPatch({ theme: 'dark', hasSeenOnboarding: true, focusedGoalId: 'g1' });

    const { data } = await readBackupExtras();

    expect(data.settings).toEqual({ theme: 'dark' });
  });

  it('names a section it could not read and keeps the others', async () => {
    await setQuickLinksRaw(quickLinks(1));
    await chrome.storage.local.set({ [STORAGE_KEYS.REMINDERS]: 'garbage' });

    const { data, unreadable } = await readBackupExtras();

    expect(unreadable).toEqual(['reminders']);
    expect(data.quickLinks).toHaveLength(1);
  });
});

describe('restoreSection', () => {
  it('restores quote collections', async () => {
    await restoreSection('collections', { ...EMPTY_BACKUP, collections: [COLLECTION] }, true);

    expect(await getCollectionsRaw()).toEqual([COLLECTION]);
  });

  it('restores concept cards with their review schedule', async () => {
    const card = conceptCardFactory.build();

    await restoreSection('conceptCards', { ...EMPTY_BACKUP, conceptCards: [card] }, true);

    expect((await getConceptCardsRaw())[0].schedule).toEqual(card.schedule);
  });

  describe('reminders', () => {
    it('schedules the alert of a restored reminder', async () => {
      const reminder = reminderFactory.build();

      await restoreSection('reminders', { ...EMPTY_BACKUP, reminders: [reminder] }, true);

      expect(scheduleAt).toHaveBeenCalledWith(
        `reminder-${reminder.id}`,
        new Date(reminder.dueDate)
      );
    });

    it('restores a missed one-off without alerting for it', async () => {
      const missed = reminderFactory.build({ dueDate: '2020-01-01T09:00:00.000Z' });

      await restoreSection('reminders', { ...EMPTY_BACKUP, reminders: [missed] }, true);

      expect(await getRemindersRaw()).toEqual([{ ...missed, notified: true }]);
      expect(scheduleAt).not.toHaveBeenCalled();
    });

    it('moves a missed recurring reminder to its next occurrence', async () => {
      const missed = recurringReminderFactory.build({ dueDate: '2026-01-01T09:00:00.000Z' });

      await restoreSection('reminders', { ...EMPTY_BACKUP, reminders: [missed] }, true);

      const [restored] = await getRemindersRaw();
      expect(new Date(restored.dueDate).getTime()).toBeGreaterThan(Date.now());
    });

    it('leaves a reminder that is already here alone', async () => {
      const mine = reminderFactory.build({ id: 'same', text: 'Mine' });
      await setRemindersRaw([mine]);

      const counts = await restoreSection(
        'reminders',
        { ...EMPTY_BACKUP, reminders: [{ ...mine, text: 'From the backup' }] },
        true
      );

      expect(counts).toMatchObject({ importedCount: 0, skippedCount: 1 });
      expect(await getRemindersRaw()).toEqual([mine]);
    });

    it('brings habit history along', async () => {
      await restoreSection('reminders', { ...EMPTY_BACKUP, habitHistory: [HABIT_DAY] }, true);

      expect(await getHabitHistoryRaw()).toEqual([HABIT_DAY]);
    });
  });

  describe('quick links', () => {
    it('fails the restore when the links cannot be saved', async () => {
      await setQuickLinksRaw([]);
      vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('QUOTA_BYTES'));

      await expect(
        restoreSection('quickLinks', { ...EMPTY_BACKUP, quickLinks: quickLinks(1) }, true)
      ).rejects.toThrow();
    });

    it('keeps the links already pinned when the backup does not fit', async () => {
      const mine = quickLinks(10, 'mine');
      await setQuickLinksRaw(mine);

      const counts = await restoreSection(
        'quickLinks',
        { ...EMPTY_BACKUP, quickLinks: quickLinks(5, 'backup') },
        true
      );

      const stored = await getQuickLinksRaw();
      expect(stored).toHaveLength(12);
      expect(stored.slice(0, 10)).toEqual(mine);
      expect(counts).toEqual({ importedCount: 2, skippedCount: 3 });
    });

    it('updates matching links without dropping any when the backup does not fit', async () => {
      const mine = quickLinks(12, 'mine');
      await setQuickLinksRaw(mine);
      const renamed = mine.slice(0, 6).map((link) => ({ ...link, title: 'From the backup' }));

      const counts = await restoreSection(
        'quickLinks',
        { ...EMPTY_BACKUP, quickLinks: [...quickLinks(6, 'backup'), ...renamed] },
        false
      );

      expect(await getQuickLinksRaw()).toEqual([...renamed, ...mine.slice(6)]);
      expect(counts).toEqual({ importedCount: 6, skippedCount: 6 });
    });
  });

  describe('settings', () => {
    it('applies the settings in the backup', async () => {
      await restoreSection('settings', { ...EMPTY_BACKUP, settings: { theme: 'dark' } }, true);

      expect((await getSettings()).theme).toBe('dark');
    });

    it('never overwrites a note that is already here', async () => {
      await setSettingsPatch({ note: 'Mine' });

      await restoreSection(
        'settings',
        { ...EMPTY_BACKUP, settings: { theme: 'dark', note: 'From the backup' } },
        true
      );

      expect((await getSettings()).note).toBe('Mine');
    });

    it('restores the note when there is none', async () => {
      await restoreSection('settings', { ...EMPTY_BACKUP, settings: { note: 'Backed up' } }, true);

      expect((await getSettings()).note).toBe('Backed up');
    });
  });
});
