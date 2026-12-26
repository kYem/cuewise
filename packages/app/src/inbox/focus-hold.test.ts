// @vitest-environment jsdom
import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore, setSettingsPatch } from '@cuewise/storage';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  persistTimer,
  STARTED_AT,
  savedTimer,
} from '../stores/__fixtures__/pomodoro-timer.fixtures';
import { inboxHoldUntil } from './focus-hold';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('inboxHoldUntil', () => {
  it('holds until the saved work session ends', async () => {
    await persistTimer(savedTimer());

    expect(await inboxHoldUntil(STARTED_AT)).toBe(STARTED_AT + 25 * 60_000);
  });

  it('does not hold when the setting is off', async () => {
    await persistTimer(savedTimer());
    await setSettingsPatch({ inboxHoldDuringFocus: false });

    expect(await inboxHoldUntil(STARTED_AT)).toBeNull();
  });

  it('does not hold when the saved timer cannot be read', async () => {
    await chrome.storage.local.set({ pomodoroState: '{not json' });

    expect(await inboxHoldUntil(STARTED_AT)).toBeNull();
  });
});
