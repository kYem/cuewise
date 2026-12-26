import { afterEach, describe, expect, it } from 'vitest';
import { persistTimer, STARTED_AT, savedTimer } from './__fixtures__/pomodoro-timer.fixtures';
import { readWorkSessionEnd, workSessionEnd } from './pomodoro-session-end';
import { usePomodoroStore } from './pomodoro-store';

describe('workSessionEnd', () => {
  it('ends a running work session at its start plus the time left', () => {
    expect(workSessionEnd(savedTimer(), STARTED_AT + 1_000)).toBe(STARTED_AT + 25 * 60_000);
  });

  it('stops once the derived end has passed', () => {
    expect(workSessionEnd(savedTimer({ timeRemaining: 60 }), STARTED_AT + 61_000)).toBeNull();
  });

  it('has no end during a break', () => {
    expect(workSessionEnd(savedTimer({ sessionType: 'break' }), STARTED_AT)).toBeNull();
  });

  it('has no end while the session is paused', () => {
    expect(workSessionEnd(savedTimer({ status: 'paused' }), STARTED_AT)).toBeNull();
  });

  it('has no end when no timer was ever saved', () => {
    expect(workSessionEnd(undefined, STARTED_AT)).toBeNull();
  });
});

describe('readWorkSessionEnd', () => {
  afterEach(() => {
    usePomodoroStore.getState().reset();
  });

  it('reads the end of a session the store itself saved', async () => {
    await chrome.storage.local.remove('pomodoroState');

    usePomodoroStore.getState().start();

    await expect.poll(() => readWorkSessionEnd(Date.now())).toBeGreaterThan(Date.now());
  });

  it('reads the end of a persisted session', async () => {
    await persistTimer(savedTimer());

    expect(await readWorkSessionEnd(STARTED_AT)).toBe(STARTED_AT + 25 * 60_000);
  });

  it('has no end when no timer was saved', async () => {
    await chrome.storage.local.remove('pomodoroState');

    expect(await readWorkSessionEnd(STARTED_AT)).toBeNull();
  });
});
