import { expect, test, type Worker } from '@playwright/test';
import {
  launchExtension,
  leaveSecondsOnTimer,
  openNewTab,
  readSavedTimer,
  startTimerFromPage,
} from './extension-harness';

function savedSessionCount(worker: Worker): Promise<number> {
  return worker.evaluate(async () => {
    const { pomodoroSessions: local = [] } = await chrome.storage.local.get('pomodoroSessions');
    const { pomodoroSessions: synced = [] } = await chrome.storage.sync.get('pomodoroSessions');
    return local.length + synced.length;
  });
}

test('a running timer stays paused after another tab pauses it', async () => {
  const session = await launchExtension();
  const insights = await startTimerFromPage(session);
  await insights.evaluate(() => {
    window.location.hash = 'insights';
  });
  await expect(insights.getByRole('heading', { name: 'Your Insights' })).toBeVisible();
  const started = await readSavedTimer(session.worker);

  const other = await session.context.newPage();
  await other.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await other.waitForTimeout(2_500);
  expect(await readSavedTimer(session.worker)).toEqual(started);
  await other.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(async () => (await readSavedTimer(session.worker)).status).toBe('paused');
  const paused = await readSavedTimer(session.worker);
  await other.waitForTimeout(1_500);

  expect(paused.timeRemaining).toBeLessThanOrEqual(Number(started.timeRemaining) - 2);
  expect(await readSavedTimer(session.worker)).toEqual(paused);
  await session.context.close();
});

test('two open tabs finish a session once', async () => {
  const session = await launchExtension();
  await startTimerFromPage(session);
  const other = await session.context.newPage();
  await other.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await expect(other.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();

  await leaveSecondsOnTimer(session.worker, 2);

  await expect
    .poll(async () => (await readSavedTimer(session.worker)).sessionType, { timeout: 5_000 })
    .toBe('break');
  const onBreak = await readSavedTimer(session.worker);
  await other.waitForTimeout(1_500);
  expect(await savedSessionCount(session.worker)).toBe(1);
  expect(await readSavedTimer(session.worker)).toEqual(onBreak);
  await session.context.close();
});

test('opening several tabs after the end finishes the session once', async () => {
  const session = await launchExtension();
  const first = await startTimerFromPage(session);
  await first.goto('about:blank');
  await leaveSecondsOnTimer(session.worker, -60);

  const tabs = await Promise.all([1, 2, 3].map(() => session.context.newPage()));
  await Promise.all(
    tabs.map((tab) => tab.goto(`chrome-extension://${session.extensionId}/index.html`))
  );

  await expect
    .poll(async () => (await readSavedTimer(session.worker)).sessionType, { timeout: 5_000 })
    .toBe('break');
  const onBreak = await readSavedTimer(session.worker);
  await tabs[0].waitForTimeout(1_500);
  expect(await savedSessionCount(session.worker)).toBe(1);
  expect(await readSavedTimer(session.worker)).toEqual(onBreak);
  await session.context.close();
});

test('the pop-out timer counts down and follows the timer into the break', async () => {
  const session = await launchExtension();
  const page = await startTimerFromPage(session);
  const opening = session.context.waitForEvent('page');
  await page.getByRole('button', { name: /^Pop out timer/ }).click();
  const popOut = await opening;
  await expect(popOut.getByText(/^24:5\d$/)).toBeVisible();

  await leaveSecondsOnTimer(session.worker, 2);

  await expect(popOut.getByText('Break', { exact: true })).toBeVisible();
  await session.context.close();
});

test('a stopwatch keeps counting with every tab closed and is saved once', async () => {
  const session = await launchExtension();
  const pomodoroUrl = `chrome-extension://${session.extensionId}/index.html#pomodoro`;
  const first = await openNewTab(session);
  await first.goto(pomodoroUrl);
  await first.getByRole('button', { name: 'Focus duration' }).click();
  await first.getByRole('button', { name: /^Stopwatch/ }).click();
  await first.keyboard.press('Escape');
  await expect(first.getByText('00:00', { exact: true })).toBeVisible();
  await first.getByTitle('Start timer').click();
  await expect
    .poll(() => readSavedTimer(session.worker))
    .toMatchObject({ status: 'running', timeRemaining: 4 * 60 * 60 });

  await session.context.newPage();
  await Promise.all(
    session.context
      .pages()
      .filter((page) => page.url().startsWith('chrome-extension://'))
      .map((page) => page.close())
  );
  await leaveSecondsOnTimer(session.worker, 4 * 60 * 60 - 125);

  const reopened = await session.context.newPage();
  await reopened.goto(pomodoroUrl);
  const clock = reopened.getByTestId('pomodoro-timer-card').getByText(/^02:\d\d$/);
  const reopenedAt = await clock.innerText();
  await expect(clock).not.toHaveText(reopenedAt);
  await reopened.getByRole('button', { name: 'Finish and save' }).click();

  await expect.poll(async () => (await readSavedTimer(session.worker)).status).toBe('idle');
  await expect(reopened.getByText('00:00', { exact: true })).toBeVisible();
  await reopened.waitForTimeout(1_000);
  expect(await savedSessionCount(session.worker)).toBe(1);
  await session.context.close();
});
