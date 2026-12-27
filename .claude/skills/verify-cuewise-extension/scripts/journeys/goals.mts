import type { JourneyContext } from '../drive.mts';

const TEXT = 'Verify: write the launch post';

export async function run({ session, expect, openNewTab, record, shot, stored }: JourneyContext) {
  const page = await openNewTab(session);
  await record(page);
  await shot(page, '1-new-tab');
  const input = page.getByRole('textbox', { name: 'Add a task' }).first();
  await input.fill(TEXT);
  await input.press('Enter');
  await expect(page.getByText(TEXT)).toBeVisible();
  await shot(page, '2-goal-added');

  const goals = (await stored<{ text: string; completed: boolean }[]>('goals')) ?? [];
  const saved = goals.find((g) => g.text === TEXT);
  expect(saved, 'goal not in chrome.storage.local').toBeDefined();

  await page.reload();
  await expect(page.getByText(TEXT)).toBeVisible();
  await shot(page, '3-after-reload');
  await page.getByRole('button', { name: 'Mark as complete' }).first().click();
  await expect(page.getByRole('img', { name: '1 of 1 goals completed' })).toBeVisible();
  await shot(page, '4-goal-complete');
  return { goals: await stored('goals') };
}
