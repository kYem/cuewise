import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore, setSettingsPatch } from '@cuewise/storage';
import { beforeEach, describe, expect, it } from 'vitest';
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

  it('still holds after every tab closed, until the derived end passes', () => {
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
  beforeEach(async () => {
    await chrome.storage.local.set({
      pomodoroState: JSON.stringify({ state: savedTimer(), version: 0 }),
    });
  });

  it('holds until the saved work session ends', async () => {
    expect(await inboxHoldUntil(NOW)).toBe(NOW + 25 * 60_000);
  });

  it('does not hold when the setting is off', async () => {
    await setSettingsPatch({ inboxHoldDuringFocus: false });

    expect(await inboxHoldUntil(NOW)).toBeNull();
  });
});
