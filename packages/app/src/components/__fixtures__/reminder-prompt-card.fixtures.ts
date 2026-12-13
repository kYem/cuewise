import type { Reminder } from '@cuewise/shared';
import { recurringReminderFactory, reminderFactory } from '@cuewise/test-utils/factories';
import { useReminderPromptStore } from '../../stores/reminder-prompt-store';
import { useReminderStore } from '../../stores/reminder-store';

export const stretch = reminderFactory.build({ id: 'r1', text: 'Stretch', completed: false });

export const water = recurringReminderFactory.build({
  id: 'r2',
  text: 'Drink water',
  recurring: { frequency: 'daily' },
});

export const nudge = recurringReminderFactory.build({
  id: 'r3',
  text: 'Time to move',
  recurring: { frequency: 'interval', intervalMinutes: 30 },
});

function promptReminders(reminders: Reminder[], scheduledFor: string): void {
  useReminderStore.setState({ reminders });
  useReminderPromptStore.setState({
    prompts: reminders.map((r) => ({
      reminderId: r.id,
      firedAt: new Date().toISOString(),
      dueDate: r.dueDate,
      scheduledFor,
    })),
    initialize: async () => {},
  });
}

/** The given reminders in the store, each with a prompt from a fire that just happened. */
export function firedReminders(...reminders: Reminder[]): void {
  promptReminders(reminders, new Date().toISOString());
}

/** As if each came due an hour ago and fired only when Chrome woke or reopened just now. */
export function missedReminders(...reminders: Reminder[]): void {
  promptReminders(reminders, new Date(Date.now() - 60 * 60_000).toISOString());
}

/** Moves the browser's visibility, as switching to or from this tab does. */
export function setTabVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
  document.dispatchEvent(new Event('visibilitychange'));
}
