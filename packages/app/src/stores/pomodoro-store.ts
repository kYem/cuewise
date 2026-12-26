import {
  createLogger,
  generateId,
  getNotifier,
  LogLevel,
  minutesToSeconds,
  type NotificationSoundType,
  type PomodoroSession,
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
import { chromeLocalStorage } from '../adapters/zustand-chrome-adapter';
import { playCompletionSound, playStartSound } from '../utils/sounds';
import { useCelebrationStore } from './celebration-store';
import { useFocusModeStore } from './focus-mode-store';
import { useSettingsStore } from './settings-store';
import { observableStorage, safeSubscribe } from './storage-changes';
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

export interface PomodoroStore {
  // State
  status: TimerStatus;
  sessionType: SessionType;
  timeRemaining: number; // in seconds
  totalTime: number; // in seconds
  sessions: PomodoroSession[];
  currentSessionId: string | null;
  isLoading: boolean;
  error: string | null;
  consecutiveWorkSessions: number; // track work sessions for long break
  selectedGoalId: string | null; // goal to work on during session
  lastTickTime: number | null; // timestamp of last tick (for resuming after all tabs closed)
  revision: number; // raised by every change except a tick, so a tick can't undo another tab's change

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
  tick: () => void;
  completeSession: (options?: { isRecovery?: boolean }) => Promise<void>;
  switchToBreak: () => void;
  switchToLongBreak: () => void;
  switchToWork: () => void;
}

function revised(changes: Partial<PomodoroStore>) {
  return (state: PomodoroStore) => ({ ...changes, revision: state.revision + 1 });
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

          const workDuration = settings.pomodoroWorkDuration;
          const breakDuration = settings.pomodoroBreakDuration;
          const longBreakDuration = settings.pomodoroLongBreakDuration;
          const longBreakInterval = settings.pomodoroLongBreakInterval;
          const ambientSound = settings.pomodoroAmbientSound;
          const ambientVolume = settings.pomodoroAmbientVolume;
          const startSound = settings.pomodoroStartSound;
          const completionSound = settings.pomodoroCompletionSound;

          // Check if timer was running when all tabs closed
          const { status, timeRemaining, lastTickTime } = get();
          logger.debug('Initialize', { status, timeRemaining, lastTickTime });

          if (status === 'running' && lastTickTime && timeRemaining > 0) {
            const now = Date.now();
            const elapsedSeconds = Math.floor((now - lastTickTime) / 1000);

            // Check if timer is ACTIVELY being ticked by another component/tab
            // If lastTickTime is within 2 seconds, another component has the Web Lock
            // and is managing the timer - don't interfere with its state
            const isActivelyTicking = now - lastTickTime < 2000;

            if (isActivelyTicking) {
              logger.debug('Timer actively ticking, skipping recovery adjustment');
              // Timer is already being managed - just load settings, don't modify timer state
              set({
                workDuration,
                breakDuration,
                longBreakDuration,
                longBreakInterval,
                ambientSound,
                ambientVolume,
                startSound,
                completionSound,
                sessions,
                isLoading: false,
              });
            } else {
              // Timer was running but tabs were closed - apply recovery logic
              const adjustedTimeRemaining = Math.max(0, timeRemaining - elapsedSeconds);
              logger.debug('Timer was running, applying recovery', {
                elapsed: elapsedSeconds,
                adjusted: adjustedTimeRemaining,
              });

              if (adjustedTimeRemaining === 0) {
                logger.debug('Timer expired, completing session');
                // Timer expired while tabs were closed
                set({
                  workDuration,
                  breakDuration,
                  longBreakDuration,
                  longBreakInterval,
                  ambientSound,
                  ambientVolume,
                  startSound,
                  completionSound,
                  sessions,
                  isLoading: false,
                  timeRemaining: 0,
                });
                // Complete the session (recovery: don't celebrate on cold start)
                get().completeSession({ isRecovery: true });
              } else {
                logger.debug('Timer still has time, resuming with adjusted time');
                // Timer still has time left - resume with adjusted time
                set({
                  workDuration,
                  breakDuration,
                  longBreakDuration,
                  longBreakInterval,
                  ambientSound,
                  ambientVolume,
                  startSound,
                  completionSound,
                  sessions,
                  isLoading: false,
                  timeRemaining: adjustedTimeRemaining,
                  lastTickTime: now, // Update to current time
                });
              }
            }
          } else {
            logger.debug('No active timer to resume');
            // An idle timer shows the full length from settings; a paused one keeps its time.
            const idleTime =
              status === 'idle'
                ? minutesToSeconds(
                    durationForSession(
                      get().sessionType,
                      workDuration,
                      breakDuration,
                      longBreakDuration
                    )
                  )
                : null;
            set({
              ...(idleTime === null ? {} : { timeRemaining: idleTime, totalTime: idleTime }),
              workDuration,
              breakDuration,
              longBreakDuration,
              longBreakInterval,
              ambientSound,
              ambientVolume,
              startSound,
              completionSound,
              sessions,
              isLoading: false,
            });
          }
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

          const workDuration = settings.pomodoroWorkDuration;
          const breakDuration = settings.pomodoroBreakDuration;
          const longBreakDuration = settings.pomodoroLongBreakDuration;
          const longBreakInterval = settings.pomodoroLongBreakInterval;
          const ambientSound = settings.pomodoroAmbientSound;
          const ambientVolume = settings.pomodoroAmbientVolume;
          const startSound = settings.pomodoroStartSound;
          const completionSound = settings.pomodoroCompletionSound;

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
                workDuration,
                breakDuration,
                longBreakDuration,
                longBreakInterval,
                ambientSound,
                ambientVolume,
                startSound,
                completionSound,
                timeRemaining: minutesToSeconds(duration),
                totalTime: minutesToSeconds(duration),
              })
            );
          } else {
            // Timer is running/paused, just update the stored settings for next session
            set(
              revised({
                workDuration,
                breakDuration,
                longBreakDuration,
                longBreakInterval,
                ambientSound,
                ambientVolume,
                startSound,
                completionSound,
              })
            );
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
        set(revised({ status: 'paused' }));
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

      tick: () => {
        const { status, timeRemaining, lastTickTime } = get();

        if (status !== 'running') {
          return;
        }

        // Reconcile against the wall clock: a backgrounded tab throttles setInterval,
        // so a flat -1 per tick drifts slow. Decrement by the seconds that actually
        // elapsed (mirrors the initialize recovery path).
        const now = Date.now();
        const elapsed = lastTickTime === null ? 1 : Math.floor((now - lastTickTime) / 1000);

        if (elapsed < 1) {
          return; // less than a second since the last tick — nothing to apply yet
        }

        if (timeRemaining > elapsed) {
          set({
            timeRemaining: timeRemaining - elapsed,
            // Advance by the whole seconds consumed (not `now`) so the sub-second
            // remainder isn't dropped — otherwise rounding accumulates into drift.
            lastTickTime: lastTickTime === null ? now : lastTickTime + elapsed * 1000,
          });
        } else {
          // Elapsed time meets or exceeds what's left — the session is done.
          get().completeSession();
        }
      },

      completeSession: async (options) => {
        const isRecovery = options?.isRecovery === true;
        const {
          currentSessionId,
          sessionType,
          totalTime,
          sessions,
          workDuration,
          breakDuration,
          longBreakDuration,
          consecutiveWorkSessions,
          longBreakInterval,
          selectedGoalId,
          startSound,
          completionSound,
        } = get();

        if (!currentSessionId) {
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
        try {
          // Defaults to on, so a value it cannot read must leave the user to press start rather
          // than run a block they may have turned off.
          const read = await readSettings();
          if (read.ok) {
            autoStartBreaks = read.settings.pomodoroAutoStartBreaks;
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
          // Paused, not left running: `tick` calls this whenever the time is up, so a running
          // timer re-enters it every second — one toast a second, and the session never lands.
          set(revised({ error: errorMessage, status: 'paused', lastTickTime: null }));
          useToastStore.getState().error(errorMessage);
          return;
        }

        // Only on a save that landed: a session held in memory alone shows in the heatmap and is
        // gone on the next reload, which reads the history back from storage.
        if (saved) {
          set({ sessions: [...sessions, completedSession] });
        }

        // Both callers are fire-and-forget, so a throw past here would be an unhandled rejection
        // with no log — and one that skips the transition leaves the timer running with the time
        // up, so the next tick re-enters and completes this same session again, every second.
        try {
          // Auto-switch logic
          if (sessionType === 'work') {
            // Celebrate a completed focus session — but not on a background-recovery
            // completion (timer expired while all tabs were closed), which would fire
            // confetti on cold start for a session the user never watched finish.
            if (!isRecovery) {
              useCelebrationStore.getState().celebrate('pomodoro');
            }

            // Increment consecutive work sessions
            const newConsecutiveCount = consecutiveWorkSessions + 1;

            // Determine next status based on auto-start setting
            const nextStatus = autoStartBreaks ? 'running' : 'idle';
            const nextSessionId = autoStartBreaks ? generateId() : null;

            // Check if it's time for long break
            if (newConsecutiveCount >= longBreakInterval) {
              set(
                revised({
                  sessionType: 'longBreak',
                  status: nextStatus,
                  currentSessionId: nextSessionId,
                  timeRemaining: minutesToSeconds(longBreakDuration),
                  totalTime: minutesToSeconds(longBreakDuration),
                  consecutiveWorkSessions: newConsecutiveCount,
                  selectedGoalId: null, // Clear selected goal
                  lastTickTime: autoStartBreaks ? Date.now() : null,
                })
              );
              if (autoStartBreaks) {
                playStartSound(startSound as NotificationSoundType);
              }
            } else {
              set(
                revised({
                  sessionType: 'break',
                  status: nextStatus,
                  currentSessionId: nextSessionId,
                  timeRemaining: minutesToSeconds(breakDuration),
                  totalTime: minutesToSeconds(breakDuration),
                  consecutiveWorkSessions: newConsecutiveCount,
                  selectedGoalId: null, // Clear selected goal
                  lastTickTime: autoStartBreaks ? Date.now() : null,
                })
              );
              if (autoStartBreaks) {
                playStartSound(startSound as NotificationSoundType);
              }
            }
          } else {
            // Break or long break completed - auto-start work if setting enabled
            const resetConsecutive = sessionType === 'longBreak' ? 0 : consecutiveWorkSessions;

            // Determine next status based on auto-start setting
            const nextStatus = autoStartBreaks ? 'running' : 'idle';
            const nextSessionId = autoStartBreaks ? generateId() : null;

            set(
              revised({
                sessionType: 'work',
                status: nextStatus,
                currentSessionId: nextSessionId,
                timeRemaining: minutesToSeconds(workDuration),
                totalTime: minutesToSeconds(workDuration),
                consecutiveWorkSessions: resetConsecutive,
                lastTickTime: autoStartBreaks ? Date.now() : null,
              })
            );

            if (autoStartBreaks) {
              playStartSound(startSound as NotificationSoundType);
            }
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
        } catch (error) {
          logger.error('Error finishing a completed pomodoro session', error);
          const resting = get();
          const duration = minutesToSeconds(
            durationForSession(
              resting.sessionType,
              resting.workDuration,
              resting.breakDuration,
              resting.longBreakDuration
            )
          );
          // Idle with no session id: the tick loop stops here and the re-entry guard holds.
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
      storage: createRevisionedStorage(() => chromeLocalStorage),
      partialize: (state) => ({
        // Only persist state data, not functions or loading/error states
        status: state.status,
        sessionType: state.sessionType,
        timeRemaining: state.timeRemaining,
        totalTime: state.totalTime,
        currentSessionId: state.currentSessionId,
        consecutiveWorkSessions: state.consecutiveWorkSessions,
        selectedGoalId: state.selectedGoalId,
        lastTickTime: state.lastTickTime, // For resuming after tabs close
        revision: state.revision,
        sessions: state.sessions,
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

/**
 * React hook to sync Pomodoro state across tabs.
 *
 * Rehydrates on a storage change reported through the KeyValueStore port, which `chromeLocalStorage`
 * only reaches on the extension backend — see the note there.
 *
 * Mounted once, in App, alongside usePomodoroLeader: a tab that counts down has to hear a pause
 * made in another tab, or it writes its running state back over it.
 */
export function usePomodoroStorageSync() {
  useEffect(() => {
    const store = observableStorage();
    if (store === null) {
      return;
    }
    // Rehydrate only: completeSession() here double-completes with tick() and skips breaks.
    const unsubscribe = safeSubscribe(store, 'the pomodoro timer', (keys, area) => {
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
