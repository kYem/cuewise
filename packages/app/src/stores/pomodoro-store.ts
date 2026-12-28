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
import { secondsLeft } from './pomodoro-session-end';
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

type TimerStatus = 'idle' | 'running' | 'paused';
type SessionType = 'work' | 'break' | 'longBreak';

/** Resolve the configured duration (minutes) for a session type. */
function durationForSession(
  sessionType: SessionType,
  workDuration: number,
  breakDuration: number,
  longBreakDuration: number
): number {
  if (sessionType === 'break') {
    return breakDuration;
  }
  if (sessionType === 'longBreak') {
    return longBreakDuration;
  }
  return workDuration;
}

function timerSettings(settings: Settings) {
  return {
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
  timeRemaining: number; // in seconds, as of lastTickTime while running; read it with secondsLeft
  totalTime: number; // in seconds
  sessions: PomodoroSession[];
  currentSessionId: string | null;
  isLoading: boolean;
  error: string | null;
  consecutiveWorkSessions: number; // track work sessions for long break
  selectedGoalId: string | null; // goal to work on during session
  lastTickTime: number | null; // when the running block started or resumed
  revision: number; // raised by every change to the timer, so an outdated tab can't undo one

  // Settings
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
          const { workDuration, breakDuration, longBreakDuration } = fromSettings;

          // An idle timer shows the full length from settings; a started one keeps its time.
          const { status, sessionType } = get();
          const idleTime =
            status === 'idle'
              ? minutesToSeconds(
                  durationForSession(sessionType, workDuration, breakDuration, longBreakDuration)
                )
              : null;
          set({
            ...(idleTime === null ? {} : { timeRemaining: idleTime, totalTime: idleTime }),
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
          const { workDuration, breakDuration, longBreakDuration } = fromSettings;

          // Only update durations if timer is idle
          if (status === 'idle') {
            const duration = durationForSession(
              sessionType,
              workDuration,
              breakDuration,
              longBreakDuration
            );

            set(
              revised({
                ...fromSettings,
                timeRemaining: minutesToSeconds(duration),
                totalTime: minutesToSeconds(duration),
              })
            );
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
        const { sessionType, workDuration, breakDuration, longBreakDuration, startSound } = get();
        const duration = durationForSession(
          sessionType,
          workDuration,
          breakDuration,
          longBreakDuration
        );

        const currentSessionId = generateId();

        // Play start sound
        playStartSound(startSound as NotificationSoundType);

        set(
          revised({
            status: 'running',
            currentSessionId,
            timeRemaining: minutesToSeconds(duration),
            totalTime: minutesToSeconds(duration),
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
        set(revised({ status: 'paused', timeRemaining: secondsLeft(get(), Date.now()) }));
      },

      resume: () => {
        set(
          revised({
            status: 'running',
            lastTickTime: Date.now(),
          })
        );
      },

      reset: () => {
        const { sessionType, workDuration, breakDuration, longBreakDuration } = get();
        const duration = durationForSession(
          sessionType,
          workDuration,
          breakDuration,
          longBreakDuration
        );

        set(
          revised({
            status: 'idle',
            currentSessionId: null,
            timeRemaining: minutesToSeconds(duration),
            totalTime: minutesToSeconds(duration),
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

          const saveResult = await addPomodoroSession(completedSession);
          saved = saveResult.success;

          if (!saveResult.success) {
            logger.error('Failed to save the completed pomodoro session', saveResult.error);
            if (
              saveResult.error.type === 'per_item_quota_exceeded' ||
              saveResult.error.type === 'quota_exceeded'
            ) {
              const message =
                'Session completed but could not save to sync storage. ' +
                'Consider disabling Chrome Sync in settings or clearing old sessions.';
              set({ error: message });
              useToastStore.getState().warning(message);
            } else {
              const message = 'Failed to save session. Please try again.';
              set({ error: message });
              useToastStore.getState().error(message);
            }
          }
        } catch (error) {
          logger.error('Error completing pomodoro session', error);
          const errorMessage = 'Failed to save session. Please try again.';
          useToastStore.getState().error(errorMessage);
          set({ error: errorMessage });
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
        if (get().status !== 'running') {
          autoStartBreaks = false;
        }

        const {
          workDuration,
          breakDuration,
          longBreakDuration,
          longBreakInterval,
          startSound,
          completionSound,
        } = { ...get(), ...fromSettings };

        // A throw that skipped the transition would leave the timer running at zero, so the next
        // page to open would complete this same session again.
        try {
          // Auto-switch logic
          if (sessionType === 'work') {
            // Celebrate a completed focus session — but not on a background-recovery
            // completion (timer expired while all tabs were closed), which would fire
            // confetti on cold start for a session the user never watched finish.
            if (!isRecovery) {
              useCelebrationStore.getState().celebrate('pomodoro');
            }
          }

          const workSessions =
            sessionType === 'work' ? consecutiveWorkSessions + 1 : consecutiveWorkSessions;
          let nextType: SessionType = 'work';
          if (sessionType === 'work') {
            nextType = workSessions >= longBreakInterval ? 'longBreak' : 'break';
          }
          const nextDuration = minutesToSeconds(
            durationForSession(nextType, workDuration, breakDuration, longBreakDuration)
          );
          const saving = set(
            revised({
              ...fromSettings,
              sessionType: nextType,
              status: autoStartBreaks ? 'running' : 'idle',
              currentSessionId: autoStartBreaks ? generateId() : null,
              timeRemaining: nextDuration,
              totalTime: nextDuration,
              consecutiveWorkSessions: sessionType === 'longBreak' ? 0 : workSessions,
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
            const newCount = consecutiveWorkSessions + 1;
            message =
              newCount >= longBreakInterval
                ? 'Work session complete! Time for a long break.'
                : 'Work session complete! Time for a break.';
          } else if (sessionType === 'longBreak') {
            message = 'Long break complete! Ready to focus?';
          } else {
            message = 'Break complete! Ready to focus?';
          }
          if (await sessionNotificationsEnabled()) {
            // Fire-and-forget: a notification failure — async rejection OR a
            // synchronous getNotifier() throw — must not fail the already-saved session.
            try {
              getNotifier()
                .notify({ id: 'pomodoro-complete', title: 'Pomodoro Timer', body: message })
                .catch((error) => {
                  logger.error('Failed to show pomodoro completion notification', error);
                });
            } catch (error) {
              logger.error('Failed to show pomodoro completion notification', error);
            }
          }
          // Keeps the leader's lock until this is stored, or another tab finishes the session again.
          await saving;
        } catch (error) {
          logger.error('Error finishing a completed pomodoro session', error);
          const duration = minutesToSeconds(
            durationForSession(get().sessionType, workDuration, breakDuration, longBreakDuration)
          );
          // Idle with no session id, so the finished session can't complete again.
          set(
            revised({
              status: 'idle',
              currentSessionId: null,
              lastTickTime: null,
              timeRemaining: duration,
              totalTime: duration,
            })
          );
        }
      },

      switchToBreak: () => {
        const { breakDuration } = get();
        set(
          revised({
            sessionType: 'break',
            status: 'idle',
            currentSessionId: null,
            timeRemaining: minutesToSeconds(breakDuration),
            totalTime: minutesToSeconds(breakDuration),
          })
        );
      },

      switchToLongBreak: () => {
        const { longBreakDuration } = get();
        set(
          revised({
            sessionType: 'longBreak',
            status: 'idle',
            currentSessionId: null,
            timeRemaining: minutesToSeconds(longBreakDuration),
            totalTime: minutesToSeconds(longBreakDuration),
          })
        );
      },

      switchToWork: () => {
        const { workDuration } = get();
        set(
          revised({
            sessionType: 'work',
            status: 'idle',
            currentSessionId: null,
            timeRemaining: minutesToSeconds(workDuration),
            totalTime: minutesToSeconds(workDuration),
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
        timeRemaining: state.timeRemaining,
        totalTime: state.totalTime,
        currentSessionId: state.currentSessionId,
        consecutiveWorkSessions: state.consecutiveWorkSessions,
        selectedGoalId: state.selectedGoalId,
        lastTickTime: state.lastTickTime,
        revision: state.revision,
        // Persist settings for timer configuration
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

/**
 * React hook to sync Pomodoro state across tabs.
 *
 * Rehydrates on a storage change reported through the KeyValueStore port, which `chromeLocalStorage`
 * only reaches on the extension backend — see the note there.
 *
 * Mounted once, in App, alongside usePomodoroLeader, so every page shows a pause made in another tab.
 */
export function usePomodoroStorageSync() {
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
