import {
  createLogger,
  generateId,
  getNotifier,
  LogLevel,
  minutesToSeconds,
  type NotificationSoundType,
  type PomodoroSession,
  type Settings,
  STORAGE_KEYS,
  type StorageError,
  type TimerMode,
} from '@cuewise/shared';
import {
  addPomodoroSession,
  getPomodoroSessions,
  getSettings,
  readSettings,
} from '@cuewise/storage';
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createRevisionedStorage } from '../adapters/revisioned-storage';
import { strictChromeLocalStorage } from '../adapters/zustand-chrome-adapter';
import { playCompletionSound, playStartSound } from '../utils/sounds';
import { useCelebrationStore } from './celebration-store';
import { useFocusModeStore } from './focus-mode-store';
import {
  countsUp,
  inPomodoro,
  STOPWATCH_LIMIT_SECONDS,
  secondsLeft,
  stoppedAtLimit,
  timerEndsAt,
} from './pomodoro-session-end';
import { useSettingsStore } from './settings-store';
import { observableStorage, safeSubscribe, sameEntities } from './storage-changes';
import { useToastStore } from './toast-store';

const logger = createLogger({
  prefix: '[PomodoroStore]',
  // Private instance — the global configureLogger() the test setup silences
  // doesn't reach it, so gate it off under vitest directly.
  enabled: !import.meta.env.TEST,
  minLevel: import.meta.env.DEV ? LogLevel.DEBUG : LogLevel.WARN,
  includeTimestamp: false,
});

/** An unreadable switch counts as on: a storage hiccup must not silence the notification. */
async function sessionNotificationsEnabled(): Promise<boolean> {
  try {
    return (await getSettings()).enableNotifications;
  } catch (error) {
    logger.error('Could not read the session notification setting; notifying anyway', error);
    return true;
  }
}

async function notifySessionEnd(body: string): Promise<void> {
  if (!(await sessionNotificationsEnabled())) {
    return;
  }
  // Fire-and-forget: a notification failure — async rejection OR a
  // synchronous getNotifier() throw — must not fail the already-saved session.
  try {
    getNotifier()
      .notify({ id: 'pomodoro-complete', title: 'Pomodoro Timer', body })
      .catch((error) => {
        logger.error('Failed to show pomodoro completion notification', error);
      });
  } catch (error) {
    logger.error('Failed to show pomodoro completion notification', error);
  }
}

const COMPLETED_BUT_STORAGE_FULL =
  'Session completed but could not save to sync storage. ' +
  'Consider disabling Chrome Sync in settings or clearing old sessions.';
const PAUSED_AS_STORAGE_FULL =
  'Storage is full, so the stopwatch is paused with its time kept. ' +
  'Free up space, then finish again.';

function reportFailedSave(
  error?: StorageError,
  storageFullMessage = COMPLETED_BUT_STORAGE_FULL
): string {
  if (error?.type === 'per_item_quota_exceeded' || error?.type === 'quota_exceeded') {
    useToastStore.getState().warning(storageFullMessage);
    return storageFullMessage;
  }
  const message = 'Failed to save session. Please try again.';
  useToastStore.getState().error(message);
  return message;
}

type TimerStatus = 'idle' | 'running' | 'paused';
type SessionType = 'work' | 'break' | 'longBreak';

type BlockSettings = Pick<
  PomodoroStore,
  'timerMode' | 'workDuration' | 'breakDuration' | 'longBreakDuration'
>;

/** A block with none of its time used: the one asked for, or work where the mode has no breaks. */
function fullBlock(requested: SessionType, settings: BlockSettings) {
  const sessionType = settings.timerMode === 'pomodoro' ? requested : 'work';
  const minutes = {
    work: settings.workDuration,
    break: settings.breakDuration,
    longBreak: settings.longBreakDuration,
  };
  const seconds =
    settings.timerMode === 'stopwatch'
      ? STOPWATCH_LIMIT_SECONDS
      : minutesToSeconds(minutes[sessionType]);
  return { sessionType, timeRemaining: seconds, totalTime: seconds };
}

function limitReachedAt(timer: PomodoroStore): number {
  return timerEndsAt(timer) ?? timer.lastTickTime ?? Date.now();
}

/** A stopwatch paused at its limit keeps the time it got there, to date the session by. */
function pausedNow(timer: PomodoroStore) {
  const timeRemaining = secondsLeft(timer, Date.now());
  const atLimit = countsUp(timer) && timeRemaining === 0;
  return {
    status: 'paused' as const,
    timeRemaining,
    ...(atLimit ? { lastTickTime: limitReachedAt(timer) } : {}),
  };
}

function timerSettings(settings: Settings) {
  return {
    timerMode: settings.timerMode,
    workDuration: settings.pomodoroWorkDuration,
    breakDuration: settings.pomodoroBreakDuration,
    longBreakDuration: settings.pomodoroLongBreakDuration,
    longBreakInterval: settings.pomodoroLongBreakInterval,
    ambientSound: settings.pomodoroAmbientSound,
    ambientVolume: settings.pomodoroAmbientVolume,
    startSound: settings.pomodoroStartSound,
    completionSound: settings.pomodoroCompletionSound,
  };
}

export interface PomodoroStore {
  // State
  status: TimerStatus;
  sessionType: SessionType;
  sessionMode: TimerMode; // the mode the current session started in
  timeRemaining: number; // in seconds, as of lastTickTime while running; read it with secondsLeft
  totalTime: number; // in seconds
  sessions: PomodoroSession[];
  currentSessionId: string | null;
  isLoading: boolean;
  error: string | null;
  consecutiveWorkSessions: number; // track work sessions for long break
  selectedGoalId: string | null; // goal to work on during session
  lastTickTime: number | null; // when the running block started or resumed, or a stopwatch hit its limit
  revision: number; // raised by every change to the timer, so an outdated tab can't undo one

  // Settings
  timerMode: TimerMode;
  workDuration: number; // in minutes
  breakDuration: number; // in minutes
  longBreakDuration: number; // in minutes
  longBreakInterval: number; // sessions before long break
  ambientSound: string;
  ambientVolume: number;
  startSound: string;
  completionSound: string;

  // Actions
  initialize: () => Promise<void>;
  reloadSettings: () => Promise<void>;
  setSelectedGoal: (goalId: string | null) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  finish: () => Promise<void>;
  completeSession: (options?: { isRecovery?: boolean }) => Promise<void>;
  switchToBreak: () => void;
  switchToLongBreak: () => void;
  switchToWork: () => void;
}

function revised(changes: Partial<PomodoroStore>) {
  return (state: PomodoroStore) => ({ ...changes, revision: state.revision + 1 });
}

/** A storage change that arrives mid-read starts a newer read, and zustand then drops this one. */
async function catchUpWithOtherTabs(): Promise<void> {
  await usePomodoroStore.persist.rehydrate();
  if (!usePomodoroStore.persist.hasHydrated()) {
    await usePomodoroStore.persist.rehydrate();
  }
}

export const usePomodoroStore = create<PomodoroStore>()(
  persist(
    (set, get) => ({
      // Initial state
      status: 'idle',
      sessionType: 'work',
      sessionMode: 'pomodoro',
      timeRemaining: 0,
      totalTime: 0,
      sessions: [],
      currentSessionId: null,
      isLoading: true,
      error: null,
      consecutiveWorkSessions: 0,
      selectedGoalId: null,
      lastTickTime: null,
      revision: 0,
      timerMode: 'pomodoro',
      workDuration: 25,
      breakDuration: 5,
      longBreakDuration: 15,
      longBreakInterval: 4,
      ambientSound: 'none',
      ambientVolume: 50,
      startSound: 'gentle',
      completionSound: 'gentle',

      initialize: async () => {
        try {
          set({ isLoading: true, error: null });

          // Load settings and sessions (state is auto-hydrated by Zustand persist)
          const [settings, sessions] = await Promise.all([getSettings(), getPomodoroSessions()]);

          const fromSettings = timerSettings(settings);

          // An idle timer shows the full length from settings; a started one keeps its time.
          const { status, sessionType } = get();
          set({
            ...(status === 'idle' ? fullBlock(sessionType, fromSettings) : {}),
            ...fromSettings,
            sessions,
            isLoading: false,
          });
        } catch (error) {
          logger.error('Error initializing pomodoro store', error);
          const errorMessage = 'Failed to load pomodoro data. Please refresh the page.';
          set({ error: errorMessage, isLoading: false });
          useToastStore.getState().error(errorMessage);
        }
      },

      reloadSettings: async () => {
        try {
          const settings = await getSettings();
          const { sessionType, status } = get();

          const fromSettings = timerSettings(settings);

          // Only update durations if timer is idle
          if (status === 'idle') {
            set(revised({ ...fromSettings, ...fullBlock(sessionType, fromSettings) }));
          } else {
            // Timer is running/paused, just update the stored settings for next session
            set(revised(fromSettings));
          }
        } catch (error) {
          logger.error('Error reloading settings', error);
          const errorMessage = 'Failed to reload settings. Please try again.';
          set({ error: errorMessage });
          useToastStore.getState().error(errorMessage);
        }
      },

      setSelectedGoal: (goalId: string | null) => {
        set(revised({ selectedGoalId: goalId }));
      },

      start: () => {
        const { sessionType, startSound } = get();
        const currentSessionId = generateId();

        // Play start sound
        playStartSound(startSound as NotificationSoundType);

        set(
          revised({
            status: 'running',
            currentSessionId,
            sessionMode: get().timerMode,
            ...fullBlock(sessionType, get()),
            lastTickTime: Date.now(),
          })
        );

        // Auto-enter focus mode if enabled and starting a work session
        const { settings } = useSettingsStore.getState();
        if (sessionType === 'work' && settings.focusModeAutoEnter && settings.focusModeEnabled) {
          useFocusModeStore.getState().enterFocusMode();
        }
      },

      pause: () => {
        set(revised(pausedNow(get())));
      },

      resume: () => {
        if (stoppedAtLimit(get())) {
          return;
        }
        set(
          revised({
            status: 'running',
            lastTickTime: Date.now(),
          })
        );
      },

      reset: () => {
        set(
          revised({
            status: 'idle',
            currentSessionId: null,
            ...fullBlock(get().sessionType, get()),
            lastTickTime: null,
          })
        );
      },

      skip: () => {
        const { sessionType, consecutiveWorkSessions, longBreakInterval } = get();

        if (sessionType === 'work') {
          // Check if we should switch to long break
          if (consecutiveWorkSessions + 1 >= longBreakInterval) {
            get().switchToLongBreak();
          } else {
            get().switchToBreak();
          }
        } else {
          // From any break back to work
          get().switchToWork();
        }
      },

      finish: async () => {
        await catchUpWithOtherTabs();
        const timer = get();
        const { currentSessionId, selectedGoalId } = timer;
        if (!currentSessionId || !countsUp(timer)) {
          return;
        }

        const left = secondsLeft(timer, Date.now());
        const elapsed = timer.totalTime - left;
        if (elapsed < 60) {
          get().reset();
          useToastStore.getState().info('Under a minute, so nothing was saved.');
          return;
        }

        const completedAt = left === 0 ? limitReachedAt(timer) : Date.now();
        const session: PomodoroSession = {
          id: currentSessionId,
          startedAt: new Date(completedAt - elapsed * 1000).toISOString(),
          completedAt: new Date(completedAt).toISOString(),
          interrupted: false,
          duration: Math.floor(elapsed / 60),
          type: 'work',
          ...(selectedGoalId ? { goalId: selectedGoalId } : {}),
        };

        let failure: string | null = null;
        try {
          const result = await addPomodoroSession(session);
          if (!result.success) {
            logger.error('Failed to save the finished stopwatch session', result.error);
            failure = reportFailedSave(result.error, PAUSED_AS_STORAGE_FULL);
          }
        } catch (error) {
          logger.error('Error saving the finished stopwatch session', error);
          failure = reportFailedSave();
        }

        await catchUpWithOtherTabs();
        if (failure === null) {
          const others = get().sessions.filter(({ id }) => id !== session.id);
          set({ sessions: [...others, session] });
        }
        if (get().currentSessionId !== currentSessionId) {
          return;
        }
        if (failure !== null) {
          set(revised({ ...pausedNow(get()), error: failure }));
          return;
        }

        set(
          revised({
            status: 'idle',
            currentSessionId: null,
            selectedGoalId: null,
            consecutiveWorkSessions: 0,
            ...fullBlock('work', get()),
            lastTickTime: null,
          })
        );
        useCelebrationStore.getState().celebrate('pomodoro');
        playCompletionSound(get().completionSound as NotificationSoundType);
      },

      completeSession: async (options) => {
        const isRecovery = options?.isRecovery === true;
        await catchUpWithOtherTabs();
        const {
          status,
          currentSessionId,
          sessionType,
          totalTime,
          consecutiveWorkSessions,
          selectedGoalId,
        } = get();

        if (!currentSessionId || status !== 'running' || secondsLeft(get(), Date.now()) > 0) {
          return;
        }

        if (countsUp(get())) {
          const saving = set(revised(pausedNow(get())));
          await notifySessionEnd('Stopwatch stopped at 4 hours');
          // Keeps the leader's lock until this is stored, or another tab notifies again.
          await saving;
          return;
        }

        // Create completed session
        const completedSession: PomodoroSession = {
          id: currentSessionId,
          startedAt: new Date(Date.now() - totalTime * 1000).toISOString(),
          completedAt: new Date().toISOString(),
          interrupted: false,
          duration: totalTime / 60, // convert back to minutes
          type: sessionType,
          ...(selectedGoalId && sessionType === 'work' ? { goalId: selectedGoalId } : {}),
        };

        // Only the persistence is guarded: the transitions, the celebration and the sounds below
        // must not be reported as "failed to save", nor pause a break that already started.
        let autoStartBreaks: boolean;
        let saved: boolean;
        let fromSettings: Partial<PomodoroStore> = {};
        try {
          const saveResult = await addPomodoroSession(completedSession);
          saved = saveResult.success;

          if (!saveResult.success) {
            logger.error('Failed to save the completed pomodoro session', saveResult.error);
            set({ error: reportFailedSave(saveResult.error) });
          }

          // Defaults to on, so a value it cannot read must leave the user to press start rather
          // than run a block they may have turned off.
          const read = await readSettings();
          if (read.ok) {
            autoStartBreaks = read.settings.pomodoroAutoStartBreaks;
            fromSettings = timerSettings(read.settings);
          } else {
            logger.error('Could not read pomodoroAutoStartBreaks; leaving the next block stopped');
            autoStartBreaks = false;
          }
        } catch (error) {
          logger.error('Error completing pomodoro session', error);
          set({ error: reportFailedSave() });
          await catchUpWithOtherTabs();
          if (get().currentSessionId === currentSessionId) {
            // Paused at zero, so resuming tries the save again.
            set(revised({ status: 'paused', timeRemaining: 0, lastTickTime: null }));
          }
          return;
        }

        await catchUpWithOtherTabs();

        // Only on a save that landed: a session held in memory alone shows in the heatmap and is
        // gone on the next reload, which reads the history back from storage.
        if (saved) {
          const others = get().sessions.filter((session) => session.id !== completedSession.id);
          set({ sessions: [...others, completedSession] });
        }

        if (get().currentSessionId !== currentSessionId) {
          return;
        }
        const latest = { ...get(), ...fromSettings };
        const { longBreakInterval, startSound, completionSound } = latest;
        const staysInPomodoro = inPomodoro(latest);
        if (get().status !== 'running' || !staysInPomodoro) {
          autoStartBreaks = false;
        }

        // A throw that skipped the transition would leave the timer running at zero, so the next
        // page to open would complete this same session again.
        try {
          // Celebrate a completed focus session — but not on a background-recovery
          // completion (timer expired while all tabs were closed), which would fire
          // confetti on cold start for a session the user never watched finish.
          if (sessionType === 'work' && !isRecovery) {
            useCelebrationStore.getState().celebrate('pomodoro');
          }

          const workSessions =
            sessionType === 'work' ? consecutiveWorkSessions + 1 : consecutiveWorkSessions;
          let nextType: SessionType = 'work';
          if (sessionType === 'work') {
            nextType = workSessions >= longBreakInterval ? 'longBreak' : 'break';
          }
          const next = fullBlock(nextType, latest);
          const saving = set(
            revised({
              ...fromSettings,
              ...next,
              status: autoStartBreaks ? 'running' : 'idle',
              currentSessionId: autoStartBreaks ? generateId() : null,
              sessionMode: latest.timerMode,
              consecutiveWorkSessions:
                sessionType === 'longBreak' || !staysInPomodoro ? 0 : workSessions,
              ...(sessionType === 'work' ? { selectedGoalId: null } : {}),
              lastTickTime: autoStartBreaks ? Date.now() : null,
            })
          );
          if (autoStartBreaks) {
            playStartSound(startSound as NotificationSoundType);
          }

          // Play completion sound
          playCompletionSound(completionSound as NotificationSoundType);

          // Notify via the platform port (the desktop build delivers this natively).
          let message = 'Session complete!';
          if (sessionType === 'work') {
            message = {
              work: 'Work session complete!',
              break: 'Work session complete! Time for a break.',
              longBreak: 'Work session complete! Time for a long break.',
            }[next.sessionType];
          } else if (sessionType === 'longBreak') {
            message = 'Long break complete! Ready to focus?';
          } else {
            message = 'Break complete! Ready to focus?';
          }
          await notifySessionEnd(message);
          // Keeps the leader's lock until this is stored, or another tab finishes the session again.
          await saving;
        } catch (error) {
          logger.error('Error finishing a completed pomodoro session', error);
          // Idle with no session id, so the finished session can't complete again.
          set(
            revised({
              status: 'idle',
              currentSessionId: null,
              lastTickTime: null,
              ...fullBlock(get().sessionType, latest),
            })
          );
        }
      },

      switchToBreak: () => {
        set(
          revised({
            status: 'idle',
            currentSessionId: null,
            ...fullBlock('break', get()),
          })
        );
      },

      switchToLongBreak: () => {
        set(
          revised({
            status: 'idle',
            currentSessionId: null,
            ...fullBlock('longBreak', get()),
          })
        );
      },

      switchToWork: () => {
        set(
          revised({
            status: 'idle',
            currentSessionId: null,
            ...fullBlock('work', get()),
          })
        );
      },
    }),
    {
      name: STORAGE_KEYS.POMODORO_STATE,
      storage: createRevisionedStorage(
        () => strictChromeLocalStorage,
        () => {
          useToastStore
            .getState()
            .error('Could not save the focus timer. Closing Cuewise may lose this session.', {
              collapseRepeats: true,
            });
        }
      ),
      merge: (persisted, current) => {
        const saved = persisted as Partial<PomodoroStore> | undefined;
        const outdated = saved?.revision !== undefined && saved.revision < current.revision;
        return outdated ? current : { ...current, ...saved };
      },
      partialize: (state) => ({
        // Only persist state data, not functions or loading/error states
        status: state.status,
        sessionType: state.sessionType,
        sessionMode: state.sessionMode,
        timeRemaining: state.timeRemaining,
        totalTime: state.totalTime,
        currentSessionId: state.currentSessionId,
        consecutiveWorkSessions: state.consecutiveWorkSessions,
        selectedGoalId: state.selectedGoalId,
        lastTickTime: state.lastTickTime,
        revision: state.revision,
        // Persist settings for timer configuration
        timerMode: state.timerMode,
        workDuration: state.workDuration,
        breakDuration: state.breakDuration,
        longBreakDuration: state.longBreakDuration,
        longBreakInterval: state.longBreakInterval,
        ambientSound: state.ambientSound,
        ambientVolume: state.ambientVolume,
      }),
      skipHydration: false, // Auto-hydrate on mount
    }
  )
);

async function reloadSessions(): Promise<void> {
  const sessions = await getPomodoroSessions();
  if (!sameEntities(sessions, usePomodoroStore.getState().sessions)) {
    usePomodoroStore.setState({ sessions });
  }
}

/** Not a revision: every tab follows on its own, and must not undo a pause made in another. */
function followTimerMode(timerMode: TimerMode): void {
  const timer = usePomodoroStore.getState();
  if (timer.timerMode === timerMode) {
    return;
  }
  usePomodoroStore.setState({
    timerMode,
    ...(timer.status === 'idle' ? fullBlock(timer.sessionType, { ...timer, timerMode }) : {}),
  });
}

/**
 * React hook to sync Pomodoro state across tabs, and the timer mode with a change made in settings.
 *
 * Rehydrates on a storage change reported through the KeyValueStore port, which `chromeLocalStorage`
 * only reaches on the extension backend — see the note there.
 *
 * Mounted once, in App, alongside usePomodoroLeader, so every page shows a pause made in another tab.
 */
export function usePomodoroStorageSync() {
  const timerLoaded = usePomodoroStore((state) => !state.isLoading);
  const timerMode = useSettingsStore((state) =>
    state.isLoading ? null : state.settings.timerMode
  );

  useEffect(() => {
    if (timerLoaded && timerMode !== null) {
      followTimerMode(timerMode);
    }
  }, [timerLoaded, timerMode]);

  useEffect(() => {
    const store = observableStorage();
    if (store === null) {
      return;
    }
    // Rehydrate only: completeSession() here would run outside the leader's lock and could finish twice.
    const unsubscribe = safeSubscribe(store, 'the pomodoro timer', (keys, area) => {
      if (keys.includes(STORAGE_KEYS.POMODORO_SESSIONS)) {
        reloadSessions().catch((error) => {
          logger.error('Could not reload the focus sessions after a storage change', error);
        });
      }
      if (area !== 'local' || !keys.includes(STORAGE_KEYS.POMODORO_STATE)) {
        return;
      }
      // Caught here, not returned: the port's guard logs a rejection without naming what failed.
      Promise.resolve(usePomodoroStore.persist.rehydrate()).catch((error) => {
        logger.error('Could not rehydrate the pomodoro timer after a storage change', error);
      });
    });
    return unsubscribe ?? undefined;
  }, []);
}
