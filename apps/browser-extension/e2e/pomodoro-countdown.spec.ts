import { expect, test, type Worker } from '@playwright/test';
import { launchExtension, openNewTab } from './extension-harness';

async function savedTimer(worker: Worker): Promise<{ status: string; timeRemaining: number }> {
  return worker.evaluate(async () => {
    const { pomodoroState } = await chrome.storage.local.get('pomodoroState');
    const saved = typeof pomodoroState === 'string' ? JSON.parse(pomodoroState) : pomodoroState;
    return { status: saved.state.status, timeRemaining: saved.state.timeRemaining };
  });
}

test('a tab on Insights counts down, and stops when another tab pauses', async () => {
  const session = await launchExtension();
  const insights = await openNewTab(session);
  await insights.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await insights.getByRole('button', { name: 'Start', exact: true }).click();
  await insights.evaluate(() => {
    window.location.hash = 'insights';
  });
  await expect(insights.getByRole('heading', { name: 'Your Insights' })).toBeVisible();

  const started = await savedTimer(session.worker);
  await expect(async () => {
    const { timeRemaining } = await savedTimer(session.worker);
    expect(timeRemaining).toBeLessThanOrEqual(started.timeRemaining - 3);
  }).toPass({ timeout: 8_000 });

  const other = await session.context.newPage();
  await other.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await other.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(async () => (await savedTimer(session.worker)).status).toBe('paused');
  const paused = await savedTimer(session.worker);
  await other.waitForTimeout(2_500);

  expect(await savedTimer(session.worker)).toEqual(paused);
  await session.context.close();
});
