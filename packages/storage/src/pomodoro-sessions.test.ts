import { configurePlatform, type KeyValueStore, STORAGE_KEYS } from '@cuewise/shared';
import { pomodoroFactory } from '@cuewise/test-utils/factories';
import { afterEach, describe, expect, it } from 'vitest';
import { recordingStore } from './__fixtures__/recording-store.fixtures';
import { LocalStorageKeyValueStore } from './local-storage-key-value-store';
import { addPomodoroSession, getPomodoroSessions } from './pomodoro-sessions';

describe('addPomodoroSession', () => {
  afterEach(() => {
    localStorage.clear();
    configurePlatform({ storage: new LocalStorageKeyValueStore() });
  });

  it('lets two concurrent sessions both land', async () => {
    configurePlatform({ storage: new LocalStorageKeyValueStore() });
    const [first, second] = pomodoroFactory.buildList(2);

    await Promise.all([addPomodoroSession(first), addPomodoroSession(second)]);

    await expect(getPomodoroSessions()).resolves.toEqual([first, second]);
  });

  it('stores a session once when two tabs both complete it', async () => {
    configurePlatform({ storage: new LocalStorageKeyValueStore() });
    const session = pomodoroFactory.build();

    await addPomodoroSession(session);
    await addPomodoroSession(session);

    await expect(getPomodoroSessions()).resolves.toEqual([session]);
  });

  it('keeps a stored row this build cannot validate', async () => {
    const newerRow = { ...pomodoroFactory.build(), type: 'nap' };
    const { store, areas } = recordingStore({
      local: { [STORAGE_KEYS.POMODORO_SESSIONS]: [newerRow] },
    });
    configurePlatform({ storage: store });
    const session = pomodoroFactory.build();

    await addPomodoroSession(session);

    expect(areas.local[STORAGE_KEYS.POMODORO_SESSIONS]).toEqual([newerRow, session]);
  });

  it('does not write over a list it could not read', async () => {
    const stored = pomodoroFactory.buildList(2);
    const { store, areas } = recordingStore({
      local: { [STORAGE_KEYS.POMODORO_SESSIONS]: stored },
    });
    const getMany: KeyValueStore['getMany'] = async (keys, area) =>
      keys.includes(STORAGE_KEYS.POMODORO_SESSIONS) ? null : store.getMany(keys, area);
    configurePlatform({ storage: { ...store, getMany } });

    await expect(addPomodoroSession(pomodoroFactory.build())).rejects.toThrow('Could not read');

    expect(areas.local[STORAGE_KEYS.POMODORO_SESSIONS]).toEqual(stored);
  });

  it('starts afresh over a stored value that is not a list', async () => {
    const { store } = recordingStore({ local: { [STORAGE_KEYS.POMODORO_SESSIONS]: 'corrupt' } });
    configurePlatform({ storage: store });
    const session = pomodoroFactory.build();

    await addPomodoroSession(session);

    await expect(getPomodoroSessions()).resolves.toEqual([session]);
  });
});
