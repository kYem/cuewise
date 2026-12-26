import { vi } from 'vitest';

export type PomodoroTab = typeof import('../pomodoro-store').usePomodoroStore;

/** A separate copy of the store, as another open tab has; it hears no storage changes on its own. */
export async function openPomodoroTab(): Promise<PomodoroTab> {
  vi.resetModules();
  const { usePomodoroStore } = await import('../pomodoro-store');
  await usePomodoroStore.persist.rehydrate();
  return usePomodoroStore;
}
