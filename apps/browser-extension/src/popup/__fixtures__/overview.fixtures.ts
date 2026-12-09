import { useReminderPromptStore } from '@cuewise/app/toolbar-overview';
import type { Reminder } from '@cuewise/shared';
import { updateReminders } from '@cuewise/storage';
import { reminderFactory } from '@cuewise/test-utils/factories';

export const WATER = reminderFactory.build({ id: 'r-water', text: 'Time to drink water' });
export const STRETCH = reminderFactory.build({ id: 'r-stretch', text: 'Stretch' });

/** Stored reminders with a prompt each, as a fire leaves them. */
export async function fired(...reminders: Reminder[]): Promise<void> {
  await updateReminders(() => reminders);
  useReminderPromptStore.setState({
    prompts: reminders.map((r) => ({
      reminderId: r.id,
      firedAt: '2026-12-06T08:55:00.000Z',
      dueDate: r.dueDate,
    })),
    initialize: async () => {},
  });
}

export function noPrompts(): void {
  useReminderPromptStore.setState({ prompts: [], initialize: async () => {} });
}

export const LOCAL_BUILD_LABEL = '5233971* · 9 Dec 20:31';
