import type { JourneyContext } from '../drive.mts';

const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();

const STRETCH = {
  id: 'stretch',
  text: 'Time to move — stretch or take a short walk 🚶',
  completed: false,
  notified: false,
  recurring: { frequency: 'interval', intervalMinutes: 30 },
};

const DENTIST = { id: 'dentist', text: 'Call the dentist', completed: false, notified: true };

const CASES = [
  {
    step: '1-fresh-recurring',
    reminders: [{ ...STRETCH, dueDate: minutes(30) }],
    prompts: [{ reminderId: 'stretch', firedAt: minutes(0), dueDate: minutes(30) }],
  },
  {
    step: '2-missed-one-off',
    reminders: [{ ...DENTIST, dueDate: minutes(-55) }],
    prompts: [{ reminderId: 'dentist', firedAt: minutes(-55), dueDate: minutes(-55) }],
  },
  {
    step: '3-missed-recurring',
    reminders: [{ ...STRETCH, dueDate: minutes(5) }],
    prompts: [{ reminderId: 'stretch', firedAt: minutes(-25), dueDate: minutes(5) }],
  },
];

/** Shoots the new-tab page for a fresh fire, a missed one-off and a missed recurring reminder. */
export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const first = await openNewTab(session);
  await first.close();
  for (const c of CASES) {
    await session.worker.evaluate(
      async ({ reminders, prompts }) => {
        await chrome.storage.local.set({ reminders, reminderPrompts: prompts });
      },
      { reminders: c.reminders, prompts: c.prompts }
    );
    const page = await session.context.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`chrome-extension://${session.extensionId}/index.html`);
    await expect(page.getByText(/main goal|focus/i).first()).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(2500);
    await shot(page, c.step);
    await page.close();
  }
}
