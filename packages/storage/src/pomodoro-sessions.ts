import { type PomodoroSession, pomodoroSessionSchema, STORAGE_KEYS } from '@cuewise/shared';
import { getValidatedListFromStorage, type StorageResult, setInStorage } from './chrome-storage';
import { withCollectionLock } from './collection-lock';
import { getListRaw } from './raw-list';
import { getStorageArea } from './settings';

// Pomodoro Sessions
export async function getPomodoroSessions(): Promise<PomodoroSession[]> {
  const area = await getStorageArea();
  const sessions = await getValidatedListFromStorage<PomodoroSession>(
    STORAGE_KEYS.POMODORO_SESSIONS,
    pomodoroSessionSchema,
    area
  );
  return sessions ?? [];
}

export async function getPomodoroSessionsRaw(): Promise<PomodoroSession[]> {
  return getListRaw<PomodoroSession>(STORAGE_KEYS.POMODORO_SESSIONS, await getStorageArea());
}

export async function setPomodoroSessionsRaw(sessions: PomodoroSession[]): Promise<StorageResult> {
  return setInStorage(STORAGE_KEYS.POMODORO_SESSIONS, sessions, await getStorageArea());
}

/**
 * Appends to what is stored now, so an import or another tab's session survives; a session two tabs
 * both complete lands once. An unreadable list is started afresh, or no session could ever save.
 */
export async function addPomodoroSession(session: PomodoroSession): Promise<StorageResult> {
  return withCollectionLock('pomodoroSessions', async () => {
    const stored = await getListRaw<PomodoroSession>(
      STORAGE_KEYS.POMODORO_SESSIONS,
      await getStorageArea(),
      { resetUnreadable: true }
    );
    const others = stored.filter((entry) => entry.id !== session.id);
    return setPomodoroSessionsRaw([...others, session]);
  });
}
