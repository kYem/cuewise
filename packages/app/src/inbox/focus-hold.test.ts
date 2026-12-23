// @vitest-environment jsdom
import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore, setSettingsPatch } from '@cuewise/storage';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  persistTimer,
  savedTimer,
  TICKED_AT,
} from '../stores/__fixtures__/pomodoro-timer.fixtures';
import { inboxHoldUntil } from './focus-hold';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('inboxHoldUntil', () => {
  it('holds until the saved work session ends', async () => {
    await persistTimer(savedTimer());

    expect(await inboxHoldUntil(TICKED_AT)).toBe(TICKED_AT + 25 * 60_000);
  });

  it('does not hold when the setting is off', async () => {
    await persistTimer(savedTimer());
    await setSettingsPatch({ inboxHoldDuringFocus: false });

    expect(await inboxHoldUntil(TICKED_AT)).toBeNull();
  });

  it('does not hold when the saved timer cannot be read', async () => {
    await chrome.storage.local.set({ pomodoroState: '{not json' });

    expect(await inboxHoldUntil(TICKED_AT)).toBeNull();
  });
});
