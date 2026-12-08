import type { JourneyContext } from '../drive.mts';
import {
  addReminderFromPage,
  findReminderId,
  waitForEvent,
} from '../../../../../apps/browser-extension/e2e/extension-harness.ts';

const TEXT = 'Verify: stretch';

export async function run({ session, expect, openNewTab, shot, stored }: JourneyContext) {
  const page = await openNewTab(session);
  // Unpacked extensions have no 30s alarm clamp, so a few seconds out is enough.
  await addReminderFromPage(page, TEXT, 6);
  await shot(page, '1-added');
  const id = await findReminderId(session.worker, TEXT);
  await waitForEvent(session.worker, id, 'armed', 5_000);
  await waitForEvent(session.worker, id, 'fired', 30_000);

  await page.reload();
  const card = page.getByRole('region', { name: TEXT });
  await expect(card).toBeVisible();
  await shot(page, '2-prompt-card');
  await card.getByRole('button', { name: 'Snooze 5 minutes' }).click();
  await waitForEvent(session.worker, id, 'snoozed', 5_000);
  await expect(card).toBeHidden();
  await shot(page, '3-snoozed');

  const reminders = (await stored<{ id: string; dueDate: string }[]>('reminders')) ?? [];
  return { reminder: reminders.find((r) => r.id === id) };
}
