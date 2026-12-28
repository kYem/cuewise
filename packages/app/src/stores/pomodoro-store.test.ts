import { configurePlatform, type Settings } from '@cuewise/shared';
import type { SettingsRead } from '@cuewise/storage';
import * as storage from '@cuewise/storage';
import { defaultSettings } from '@cuewise/test-utils/fixtures';
import { fakeNotifier, installLockManagerMock } from '@cuewise/test-utils/mocks';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sounds from '../utils/sounds';
import { usePomodoroStore } from './pomodoro-store';

// Mock storage functions
vi.mock('@cuewise/storage', () => ({
  getPomodoroSessions: vi.fn(),
  addPomodoroSession: vi.fn(),
  getSettings: vi.fn(),
  readSettings: vi.fn(),
}));

const settingsRead = (settings: Settings): SettingsRead => ({ ok: true, settings });

// Mock toast store with module-level fns so each level is inspectable across getState() calls.
const toastError = vi.fn();
const toastWarning = vi.fn();
const toastSuccess = vi.fn();
vi.mock('./toast-store', () => ({
  useToastStore: {
    getState: () => ({
      error: toastError,
      warning: toastWarning,
      success: toastSuccess,
    }),
  },
}));

// Mock sounds
vi.mock('../utils/sounds', () => ({
  playCompletionSound: vi.fn(),
  playStartSound: vi.fn(),
}));

const { celebrateMock, storeLogger } = vi.hoisted(() => ({
  celebrateMock: vi.fn(),
  storeLogger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// The store's logger is a private instance, disabled under vitest — hand it a spy instead.
vi.mock('@cuewise/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cuewise/shared')>()),
  createLogger: () => storeLogger,
}));

vi.mock('./celebration-store', () => ({
  useCelebrationStore: {
    getState: () => ({ celebrate: celebrateMock, active: null, dismiss: vi.fn() }),
  },
}));

// The Notifier is injected; assert against it instead of the global Notification.
const notifier = fakeNotifier();

// Test utilities
const setupWorkSession = (overrides = {}) => {
  usePomodoroStore.setState({
    status: 'running',
    sessionType: 'work',
    currentSessionId: 'session-123',
    timeRemaining: 0,
    totalTime: 25 * 60,
    consecutiveWorkSessions: 0,
    ...overrides,
  });
};

const setupBreakSession = (type: 'break' | 'longBreak' = 'break', overrides = {}) => {
  usePomodoroStore.setState({
    status: 'running',
    sessionType: type,
    currentSessionId: `${type}-123`,
    timeRemaining: 0,
    totalTime: type === 'break' ? 5 * 60 : 15 * 60,
    ...overrides,
  });
};

const expectAutoStarted = (sessionType: 'break' | 'longBreak') => {
  const state = usePomodoroStore.getState();
  const expectedDuration = sessionType === 'break' ? 5 * 60 : 15 * 60;

  expect(state.status).toBe('running');
  expect(state.sessionType).toBe(sessionType);
  expect(state.currentSessionId).toBeTruthy();
  expect(state.timeRemaining).toBe(expectedDuration);
  expect(state.lastTickTime).toBeTruthy();
  expect(sounds.playStartSound).toHaveBeenCalled();
};

const expectIdleTransition = (sessionType: 'work' | 'break' | 'longBreak') => {
  const state = usePomodoroStore.getState();

  expect(state.status).toBe('idle');
  expect(state.sessionType).toBe(sessionType);
  expect(state.currentSessionId).toBeNull();
  expect(state.lastTickTime).toBeNull();
  expect(sounds.playStartSound).not.toHaveBeenCalled();
};

describe('Pomodoro Store - Auto-Start Breaks', () => {
  beforeEach(() => {
    // Reset store to initial state
    usePomodoroStore.setState({
      status: 'idle',
      sessionType: 'work',
      timeRemaining: 0,
      totalTime: 0,
      sessions: [],
      currentSessionId: null,
      isLoading: false,
      error: null,
      consecutiveWorkSessions: 0,
      selectedGoalId: null,
      lastTickTime: null,
      workDuration: 25,
      breakDuration: 5,
      longBreakDuration: 15,
      longBreakInterval: 4,
      ambientSound: 'none',
      ambientVolume: 50,
    });

    // Clear all mocks
    vi.clearAllMocks();

    // Default mock implementations
    vi.mocked(storage.getPomodoroSessions).mockResolvedValue([]);
    vi.mocked(storage.addPomodoroSession).mockResolvedValue({ success: true });
    vi.mocked(storage.getSettings).mockResolvedValue(defaultSettings);
    vi.mocked(storage.readSettings).mockResolvedValue(settingsRead(defaultSettings));

    configurePlatform({ notifier });
  });

  describe('completeSession notification', () => {
    it('notifies via the platform notifier when a work session completes', async () => {
      setupWorkSession();

      await usePomodoroStore.getState().completeSession();

      expect(notifier.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Pomodoro Timer',
          body: expect.stringContaining('complete'),
        })
      );
    });

    it('still saves the session when the notification fails', async () => {
      notifier.notify.mockRejectedValueOnce(new Error('notify failed'));
      setupWorkSession();

      await expect(usePomodoroStore.getState().completeSession()).resolves.toBeUndefined();

      expect(storage.addPomodoroSession).toHaveBeenCalled();
      expect(toastError).not.toHaveBeenCalled();
    });

    it('does not notify when notifications are switched off in settings', async () => {
      vi.mocked(storage.getSettings).mockResolvedValue({
        ...defaultSettings,
        enableNotifications: false,
      });
      setupWorkSession();

      await usePomodoroStore.getState().completeSession();

      expect(notifier.notify).not.toHaveBeenCalled();
      expect(storage.addPomodoroSession).toHaveBeenCalled();
    });
  });

  describe('completeSession with auto-start enabled', () => {
    it('should auto-start break when work session completes', async () => {
      setupWorkSession();
      await usePomodoroStore.getState().completeSession();

      expectAutoStarted('break');
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
      expect(storage.addPomodoroSession).toHaveBeenCalled();
    });

    it('should auto-start long break when interval is reached', async () => {
      setupWorkSession({ consecutiveWorkSessions: 3, longBreakInterval: 4 });
      await usePomodoroStore.getState().completeSession();

      expectAutoStarted('longBreak');
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
    });

    it('should clear selected goal when auto-starting break', async () => {
      setupWorkSession({ selectedGoalId: 'goal-123' });
      await usePomodoroStore.getState().completeSession();

      expect(usePomodoroStore.getState().selectedGoalId).toBeNull();
    });
  });

  describe('completeSession with auto-start disabled', () => {
    beforeEach(() => {
      vi.mocked(storage.readSettings).mockResolvedValue(
        settingsRead({ ...defaultSettings, pomodoroAutoStartBreaks: false })
      );
    });

    it('should not auto-start break when work session completes', async () => {
      setupWorkSession();
      await usePomodoroStore.getState().completeSession();

      expectIdleTransition('break');
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
    });

    it('should not auto-start long break when interval is reached', async () => {
      setupWorkSession({ consecutiveWorkSessions: 3, longBreakInterval: 4 });
      await usePomodoroStore.getState().completeSession();

      expectIdleTransition('longBreak');
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
    });
  });

  // The default is on, so defaulting a value that cannot be read starts a block the user turned
  // off — while the settings toggle still shows it off.
  describe('completeSession with an unreadable auto-start setting', () => {
    beforeEach(() => {
      vi.mocked(storage.readSettings).mockResolvedValue({
        ok: false,
        unreadable: ['pomodoroAutoStartBreaks'],
      });
    });

    it('does not auto-start the next block', async () => {
      setupWorkSession();
      await usePomodoroStore.getState().completeSession();

      expectIdleTransition('break');
    });

    it('still saves the completed session and reports no failure', async () => {
      setupWorkSession();
      await usePomodoroStore.getState().completeSession();

      expect(usePomodoroStore.getState().sessions.map((session) => session.id)).toEqual([
        'session-123',
      ]);
      expect(usePomodoroStore.getState().error).toBeNull();
      expect(toastError).not.toHaveBeenCalled();
    });

    it('leaves a trace naming the gate it refused', async () => {
      setupWorkSession();
      await usePomodoroStore.getState().completeSession();

      expect(storeLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('pomodoroAutoStartBreaks')
      );
    });

    it('still notifies that the session ended', async () => {
      setupWorkSession();
      await usePomodoroStore.getState().completeSession();

      expect(notifier.notify).toHaveBeenCalled();
    });
  });

  describe('completeSession - break to work transitions with auto-start enabled', () => {
    it('should auto-start work session after break completes', async () => {
      setupBreakSession('break', { consecutiveWorkSessions: 1 });
      await usePomodoroStore.getState().completeSession();

      const state = usePomodoroStore.getState();
      expect(state.status).toBe('running');
      expect(state.sessionType).toBe('work');
      expect(state.currentSessionId).toBeTruthy();
      expect(state.timeRemaining).toBe(25 * 60);
      expect(state.lastTickTime).toBeTruthy();
      expect(state.consecutiveWorkSessions).toBe(1);
      expect(sounds.playStartSound).toHaveBeenCalled();
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
    });

    it('should auto-start work session after long break completes and reset count', async () => {
      setupBreakSession('longBreak', { consecutiveWorkSessions: 4 });
      await usePomodoroStore.getState().completeSession();

      const state = usePomodoroStore.getState();
      expect(state.status).toBe('running');
      expect(state.sessionType).toBe('work');
      expect(state.currentSessionId).toBeTruthy();
      expect(state.timeRemaining).toBe(25 * 60);
      expect(state.lastTickTime).toBeTruthy();
      expect(state.consecutiveWorkSessions).toBe(0);
      expect(sounds.playStartSound).toHaveBeenCalled();
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
    });
  });

  describe('completeSession - break to work transitions with auto-start disabled', () => {
    beforeEach(() => {
      vi.mocked(storage.readSettings).mockResolvedValue(
        settingsRead({ ...defaultSettings, pomodoroAutoStartBreaks: false })
      );
    });

    it('should not auto-start work session after break completes', async () => {
      setupBreakSession('break', { consecutiveWorkSessions: 1 });
      await usePomodoroStore.getState().completeSession();

      expectIdleTransition('work');
      expect(usePomodoroStore.getState().consecutiveWorkSessions).toBe(1);
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
    });

    it('should not auto-start work session after long break completes', async () => {
      setupBreakSession('longBreak', { consecutiveWorkSessions: 4 });
      await usePomodoroStore.getState().completeSession();

      expectIdleTransition('work');
      expect(usePomodoroStore.getState().consecutiveWorkSessions).toBe(0);
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
    });
  });

  describe('completeSession - consecutive work sessions tracking', () => {
    it('should increment consecutive work sessions', async () => {
      setupWorkSession({ consecutiveWorkSessions: 1 });
      await usePomodoroStore.getState().completeSession();

      expect(usePomodoroStore.getState().consecutiveWorkSessions).toBe(2);
    });

    it('should maintain consecutive count after short break', async () => {
      setupBreakSession('break', { consecutiveWorkSessions: 2 });
      await usePomodoroStore.getState().completeSession();

      expect(usePomodoroStore.getState().consecutiveWorkSessions).toBe(2);
    });

    it('should reset consecutive count after long break', async () => {
      setupBreakSession('longBreak', { consecutiveWorkSessions: 4 });
      await usePomodoroStore.getState().completeSession();

      expect(usePomodoroStore.getState().consecutiveWorkSessions).toBe(0);
    });
  });

  describe('completeSession - session saving', () => {
    it('should save completed work session with goalId if selected', async () => {
      setupWorkSession({ selectedGoalId: 'goal-123' });
      await usePomodoroStore.getState().completeSession();

      const savedSession = vi.mocked(storage.addPomodoroSession).mock.calls[0][0];
      expect(savedSession).toMatchObject({
        type: 'work',
        goalId: 'goal-123',
        interrupted: false,
      });
    });

    it('should save completed break session without goalId', async () => {
      setupBreakSession('break', { selectedGoalId: 'goal-123' });
      await usePomodoroStore.getState().completeSession();

      const savedSession = vi.mocked(storage.addPomodoroSession).mock.calls[0][0];
      expect(savedSession).toMatchObject({ type: 'break' });
      expect(savedSession).not.toHaveProperty('goalId');
    });
  });

  describe('initialize - active timer handling', () => {
    it('leaves a running timer as it was saved', async () => {
      const running = { timeRemaining: 280, lastTickTime: Date.now() - 10_000 };
      setupBreakSession('break', running);

      await usePomodoroStore.getState().initialize();

      expect(usePomodoroStore.getState()).toMatchObject({ status: 'running', ...running });
    });

    it('shows the full work length on a timer that has never run', async () => {
      usePomodoroStore.setState({
        status: 'idle',
        sessionType: 'work',
        timeRemaining: 0,
        totalTime: 0,
      });

      await usePomodoroStore.getState().initialize();

      const state = usePomodoroStore.getState();
      expect(state.timeRemaining).toBe(defaultSettings.pomodoroWorkDuration * 60);
      expect(state.totalTime).toBe(defaultSettings.pomodoroWorkDuration * 60);
    });

    it('keeps the time left on a paused timer', async () => {
      usePomodoroStore.setState({
        status: 'paused',
        sessionType: 'work',
        timeRemaining: 600,
        totalTime: 25 * 60,
      });

      await usePomodoroStore.getState().initialize();

      expect(usePomodoroStore.getState().timeRemaining).toBe(600);
    });
  });
});

describe('completeSession celebration trigger', () => {
  beforeEach(() => {
    celebrateMock.mockClear();
    vi.mocked(storage.getSettings).mockResolvedValue(defaultSettings);
    vi.mocked(storage.readSettings).mockResolvedValue(settingsRead(defaultSettings));
    vi.mocked(storage.addPomodoroSession).mockResolvedValue({ success: true });
  });

  it('celebrates when a work session completes', async () => {
    setupWorkSession();
    await usePomodoroStore.getState().completeSession();
    expect(celebrateMock).toHaveBeenCalledWith('pomodoro');
  });

  it('does not celebrate when a break completes', async () => {
    setupBreakSession('break');
    await usePomodoroStore.getState().completeSession();
    expect(celebrateMock).not.toHaveBeenCalled();
  });

  it('does not celebrate when a long break completes', async () => {
    setupBreakSession('longBreak');
    await usePomodoroStore.getState().completeSession();
    expect(celebrateMock).not.toHaveBeenCalled();
  });

  it('does not celebrate on a background-recovery completion', async () => {
    setupWorkSession();
    await usePomodoroStore.getState().completeSession({ isRecovery: true });
    expect(celebrateMock).not.toHaveBeenCalled();
  });
});

describe('completeSession when something gets in the way', () => {
  beforeEach(() => {
    usePomodoroStore.setState({
      status: 'idle',
      sessionType: 'work',
      timeRemaining: 0,
      totalTime: 0,
      sessions: [],
      currentSessionId: null,
      isLoading: false,
      error: null,
      consecutiveWorkSessions: 0,
      selectedGoalId: null,
      lastTickTime: null,
      workDuration: 25,
      breakDuration: 5,
      longBreakDuration: 15,
      longBreakInterval: 4,
      ambientSound: 'none',
      ambientVolume: 50,
    });
    vi.clearAllMocks();
    vi.mocked(storage.getPomodoroSessions).mockResolvedValue([]);
    vi.mocked(storage.addPomodoroSession).mockResolvedValue({ success: true });
    vi.mocked(storage.getSettings).mockResolvedValue(defaultSettings);
    vi.mocked(storage.readSettings).mockResolvedValue(settingsRead(defaultSettings));
    configurePlatform({ notifier });
  });

  it('does nothing when another tab paused it', async () => {
    setupWorkSession({ status: 'paused' });

    await usePomodoroStore.getState().completeSession();

    expect(storage.addPomodoroSession).not.toHaveBeenCalled();
  });

  it('does nothing when another tab gave it more time', async () => {
    setupWorkSession({ timeRemaining: 60, lastTickTime: Date.now() });

    await usePomodoroStore.getState().completeSession();

    expect(storage.addPomodoroSession).not.toHaveBeenCalled();
  });

  it('keeps to the sounds in settings when the page has not loaded them yet', async () => {
    vi.mocked(storage.readSettings).mockResolvedValue(
      settingsRead({ ...defaultSettings, pomodoroCompletionSound: 'none' })
    );
    setupWorkSession({ completionSound: 'gentle' });

    await usePomodoroStore.getState().completeSession();

    expect(sounds.playCompletionSound).toHaveBeenCalledWith('none');
  });

  it('keeps to the start sound in settings when the page has not loaded it yet', async () => {
    vi.mocked(storage.readSettings).mockResolvedValue(
      settingsRead({
        ...defaultSettings,
        pomodoroAutoStartBreaks: true,
        pomodoroStartSound: 'none',
      })
    );
    setupWorkSession({ startSound: 'gentle' });

    await usePomodoroStore.getState().completeSession();

    expect(sounds.playStartSound).toHaveBeenCalledWith('none');
  });

  it('gives the break the length in settings, not the one saved with the session', async () => {
    vi.mocked(storage.readSettings).mockResolvedValue(
      settingsRead({ ...defaultSettings, pomodoroBreakDuration: 10 })
    );
    setupWorkSession({ breakDuration: 5 });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState().totalTime).toBe(600);
  });

  it('takes the long break when settings now ask for it', async () => {
    vi.mocked(storage.readSettings).mockResolvedValue(
      settingsRead({ ...defaultSettings, pomodoroLongBreakInterval: 2 })
    );
    setupWorkSession({ consecutiveWorkSessions: 1, longBreakInterval: 4 });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState().sessionType).toBe('longBreak');
  });

  it('lists a finished session once when the list reloads during the finish', async () => {
    setupWorkSession();
    vi.mocked(storage.addPomodoroSession).mockImplementationOnce(async (session) => {
      usePomodoroStore.setState({ sessions: [session] });
      return { success: true };
    });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState().sessions).toHaveLength(1);
  });

  it('leaves the timer reset when it is reset during a save that throws', async () => {
    setupWorkSession();
    vi.mocked(storage.addPomodoroSession).mockImplementationOnce(async () => {
      usePomodoroStore.getState().reset();
      throw new Error('storage unavailable');
    });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState().status).toBe('idle');
  });

  it('says so when the timer itself cannot be saved', async () => {
    vi.useFakeTimers();
    const removeLockManager = installLockManagerMock();
    const set = vi.mocked(chrome.storage.local.set);
    const save = set.getMockImplementation() as (items: object) => Promise<void>;
    set.mockRejectedValue(new Error('disk full'));

    usePomodoroStore.getState().start();
    await vi.advanceTimersByTimeAsync(6_000);
    set.mockImplementation(save);
    removeLockManager();
    vi.useRealTimers();

    expect(toastError).toHaveBeenCalledWith(
      expect.stringContaining('Could not save the focus timer'),
      { collapseRepeats: true }
    );
  });

  it('says so when saving throws', async () => {
    vi.mocked(storage.readSettings).mockRejectedValue(new Error('storage unavailable'));
    setupWorkSession();

    await usePomodoroStore.getState().completeSession();

    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it('pauses at zero when saving throws', async () => {
    vi.mocked(storage.readSettings).mockRejectedValue(new Error('storage unavailable'));
    setupWorkSession({ timeRemaining: 3, lastTickTime: Date.now() - 5000 });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState()).toMatchObject({ status: 'paused', timeRemaining: 0 });
  });

  it('leaves the timer reset when it is reset during the save', async () => {
    setupWorkSession();
    vi.mocked(storage.addPomodoroSession).mockImplementationOnce(async () => {
      usePomodoroStore.getState().reset();
      return { success: true };
    });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState()).toMatchObject({ status: 'idle', sessionType: 'work' });
  });

  it('leaves the next block stopped when it is paused during the save', async () => {
    setupWorkSession();
    vi.mocked(storage.addPomodoroSession).mockImplementationOnce(async () => {
      usePomodoroStore.getState().pause();
      return { success: true };
    });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState()).toMatchObject({ status: 'idle', sessionType: 'break' });
  });

  // The session did save; only the confetti threw. Reporting that as "failed to save" is a lie.
  it('does not report a saved session as failed when the celebration throws', async () => {
    celebrateMock.mockImplementationOnce(() => {
      throw new Error('confetti failed');
    });
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      timeRemaining: 0,
      totalTime: 25 * 60,
      lastTickTime: Date.now(),
    });

    await usePomodoroStore.getState().completeSession();

    expect(storage.addPomodoroSession).toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it('does not append the completed session again when the transition throws', async () => {
    celebrateMock.mockImplementationOnce(() => {
      throw new Error('confetti failed');
    });
    setupWorkSession({ currentSessionId: 'sess-1', sessions: [] });

    await usePomodoroStore.getState().completeSession();
    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState().sessions.map((session) => session.id)).toEqual(['sess-1']);
    expect(usePomodoroStore.getState().status).not.toBe('running');
  });

  it('logs a throw that lands past the save', async () => {
    celebrateMock.mockImplementationOnce(() => {
      throw new Error('confetti failed');
    });
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      timeRemaining: 0,
      totalTime: 25 * 60,
      lastTickTime: Date.now(),
    });

    await usePomodoroStore.getState().completeSession();

    expect(storeLogger.error).toHaveBeenCalledWith(
      expect.stringContaining('finishing'),
      expect.any(Error)
    );
  });

  // A session kept in memory alone shows in the heatmap and is gone on the next reload.
  it('does not keep a session the save refused', async () => {
    vi.mocked(storage.addPomodoroSession).mockResolvedValue({
      success: false,
      error: { type: 'unknown', message: 'write failed' },
    });
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      sessions: [],
      timeRemaining: 0,
      totalTime: 25 * 60,
      lastTickTime: Date.now(),
    });

    await usePomodoroStore.getState().completeSession();

    expect(usePomodoroStore.getState().sessions).toEqual([]);
    expect(usePomodoroStore.getState().error).toBe('Failed to save session. Please try again.');
    expect(storeLogger.error).toHaveBeenCalledWith(expect.stringContaining('save'), {
      type: 'unknown',
      message: 'write failed',
    });
  });
});
