import { expect, test } from '@playwright/test';
import { launchExtension, readSavedTimer, startTimerFromPage } from './extension-harness';

test('a tab counting down on Insights stops when another tab pauses', async () => {
  const session = await launchExtension();
  const insights = await startTimerFromPage(session);
  await insights.evaluate(() => {
    window.location.hash = 'insights';
  });
  await expect(insights.getByRole('heading', { name: 'Your Insights' })).toBeVisible();

  const started = await readSavedTimer(session.worker);
  await expect(async () => {
    const { timeRemaining } = await readSavedTimer(session.worker);
    expect(timeRemaining).toBeLessThanOrEqual(Number(started.timeRemaining) - 3);
  }).toPass({ timeout: 8_000 });

  const other = await session.context.newPage();
  await other.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await other.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(async () => (await readSavedTimer(session.worker)).status).toBe('paused');
  const paused = await readSavedTimer(session.worker);
  await other.waitForTimeout(2_500);

  expect(await readSavedTimer(session.worker)).toEqual(paused);
  await session.context.close();
});
