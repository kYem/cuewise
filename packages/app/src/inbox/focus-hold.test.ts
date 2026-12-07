import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore, setSettingsPatch } from '@cuewise/storage';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { NOW, savedTimer } from './__fixtures__/inbox.fixtures';
import { inboxHoldUntil, workSessionEnd } from './focus-hold';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('workSessionEnd', () => {
  it('ends a running work session at its last tick plus the time left', () => {
    expect(workSessionEnd(savedTimer(), NOW + 1_000)).toBe(NOW + 25 * 60_000);
  });

  it('stops holding once the derived end has passed', () => {
    expect(workSessionEnd(savedTimer({ timeRemaining: 60 }), NOW + 61_000)).toBeNull();
  });

  it('does not hold during a break', () => {
    expect(workSessionEnd(savedTimer({ sessionType: 'break' }), NOW)).toBeNull();
  });

  it('does not hold while the session is paused', () => {
    expect(workSessionEnd(savedTimer({ status: 'paused' }), NOW)).toBeNull();
  });

  it('does not hold when no timer was ever saved', () => {
    expect(workSessionEnd(null, NOW)).toBeNull();
  });
});

describe('inboxHoldUntil', () => {
  afterEach(() => {
    usePomodoroStore.getState().reset();
  });

  beforeEach(async () => {
    await chrome.storage.local.set({
      pomodoroState: JSON.stringify({ state: savedTimer(), version: 0 }),
    });
  });

  it('holds for a session the timer itself saved', async () => {
    await chrome.storage.local.remove('pomodoroState');

    usePomodoroStore.getState().start();

    await expect.poll(() => inboxHoldUntil(Date.now())).toBeGreaterThan(Date.now());
  });

  it('does not hold when no timer was saved', async () => {
    await chrome.storage.local.remove('pomodoroState');

    expect(await inboxHoldUntil(NOW)).toBeNull();
  });

  it('does not hold when the saved timer cannot be read', async () => {
    await chrome.storage.local.set({ pomodoroState: '{not json' });

    expect(await inboxHoldUntil(NOW)).toBeNull();
  });

  it('holds until the saved work session ends', async () => {
    expect(await inboxHoldUntil(NOW)).toBe(NOW + 25 * 60_000);
  });

  it('does not hold when the setting is off', async () => {
    await setSettingsPatch({ inboxHoldDuringFocus: false });

    expect(await inboxHoldUntil(NOW)).toBeNull();
  });
});
