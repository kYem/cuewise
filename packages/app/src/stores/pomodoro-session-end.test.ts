import { afterEach, describe, expect, it } from 'vitest';
import { persistTimer, savedTimer, TICKED_AT } from './__fixtures__/pomodoro-timer.fixtures';
import { readWorkSessionEnd, workSessionEnd } from './pomodoro-session-end';
import { usePomodoroStore } from './pomodoro-store';

describe('workSessionEnd', () => {
  it('ends a running work session at its last tick plus the time left', () => {
    expect(workSessionEnd(savedTimer(), TICKED_AT + 1_000)).toBe(TICKED_AT + 25 * 60_000);
  });

  it('stops once the derived end has passed', () => {
    expect(workSessionEnd(savedTimer({ timeRemaining: 60 }), TICKED_AT + 61_000)).toBeNull();
  });

  it('has no end during a break', () => {
    expect(workSessionEnd(savedTimer({ sessionType: 'break' }), TICKED_AT)).toBeNull();
  });

  it('has no end while the session is paused', () => {
    expect(workSessionEnd(savedTimer({ status: 'paused' }), TICKED_AT)).toBeNull();
  });

  it('has no end when no timer was ever saved', () => {
    expect(workSessionEnd(undefined, TICKED_AT)).toBeNull();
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

    expect(await readWorkSessionEnd(TICKED_AT)).toBe(TICKED_AT + 25 * 60_000);
  });

  it('has no end when no timer was saved', async () => {
    await chrome.storage.local.remove('pomodoroState');

    expect(await readWorkSessionEnd(TICKED_AT)).toBeNull();
  });
});
