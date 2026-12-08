import { configurePlatform, type Settings } from '@cuewise/shared';
import type { SettingsRead } from '@cuewise/storage';
import * as storage from '@cuewise/storage';
import { defaultSettings } from '@cuewise/test-utils/fixtures';
import { fakeNotifier } from '@cuewise/test-utils/mocks';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sounds from '../utils/sounds';
import { usePomodoroStore } from './pomodoro-store';

// Mock storage functions
vi.mock('@cuewise/storage', () => ({
  getPomodoroSessions: vi.fn(),
  setPomodoroSessions: vi.fn(),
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

// completeSession awaits readSettings() before it writes, so a fire-and-forget tick has not
// reached the write when the caller's next statement runs.
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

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
    vi.mocked(storage.setPomodoroSessions).mockResolvedValue({ success: true });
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

      expect(storage.setPomodoroSessions).toHaveBeenCalled();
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
      expect(storage.setPomodoroSessions).toHaveBeenCalled();
    });
  });

  describe('completeSession with auto-start enabled', () => {
    it('should auto-start break when work session completes', async () => {
      setupWorkSession();
      await usePomodoroStore.getState().completeSession();

      expectAutoStarted('break');
      expect(sounds.playCompletionSound).toHaveBeenCalledOnce();
      expect(storage.setPomodoroSessions).toHaveBeenCalled();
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

      const savedSessions = vi.mocked(storage.setPomodoroSessions).mock.calls[0][0];
      expect(savedSessions[0]).toMatchObject({
        type: 'work',
        goalId: 'goal-123',
        interrupted: false,
      });
    });

    it('should save completed break session without goalId', async () => {
      setupBreakSession('break', { selectedGoalId: 'goal-123' });
      await usePomodoroStore.getState().completeSession();

      const savedSessions = vi.mocked(storage.setPomodoroSessions).mock.calls[0][0];
      expect(savedSessions[0]).toMatchObject({ type: 'break' });
      expect(savedSessions[0]).not.toHaveProperty('goalId');
    });
  });

  describe('initialize - active timer handling', () => {
    it('should NOT modify lastTickTime when timer is actively ticking', async () => {
      // Simulate: timer is running and was just ticked (lastTickTime is recent)
      const now = Date.now();
      const originalLastTickTime = now - 500; // Ticked 500ms ago
      const currentTimeRemaining = 280; // 4:40 remaining

      usePomodoroStore.setState({
        status: 'running',
        sessionType: 'break',
        currentSessionId: 'break-123',
        timeRemaining: currentTimeRemaining,
        totalTime: 5 * 60,
        lastTickTime: originalLastTickTime,
        consecutiveWorkSessions: 1,
      });

      // Call initialize (simulates navigating to Pomodoro page)
      await usePomodoroStore.getState().initialize();

      // lastTickTime should NOT be updated - let the active ticker manage it
      const state = usePomodoroStore.getState();
      expect(state.timeRemaining).toBe(currentTimeRemaining);
      expect(state.lastTickTime).toBe(originalLastTickTime); // Should NOT change
      expect(state.status).toBe('running');
      expect(state.sessionType).toBe('break');
    });

    it('should STILL apply recovery when timer was running but tabs were closed', async () => {
      // Simulate: timer was running but all tabs closed 10 seconds ago
      const now = Date.now();
      const originalTimeRemaining = 280; // 4:40 remaining

      usePomodoroStore.setState({
        status: 'running',
        sessionType: 'break',
        currentSessionId: 'break-123',
        timeRemaining: originalTimeRemaining,
        totalTime: 5 * 60,
        lastTickTime: now - 10000, // Ticked 10 seconds ago (tabs were closed)
        consecutiveWorkSessions: 1,
      });

      await usePomodoroStore.getState().initialize();

      // timeRemaining SHOULD be adjusted (recovery logic)
      const state = usePomodoroStore.getState();
      expect(state.timeRemaining).toBe(originalTimeRemaining - 10); // Adjusted by ~10 seconds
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
    // setPomodoroSessions returns Promise<StorageResult> = { success: boolean }.
    vi.mocked(storage.setPomodoroSessions).mockResolvedValue({ success: true });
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

describe('Pomodoro Store - tick wall-clock reconciliation (#159)', () => {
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
    vi.mocked(storage.setPomodoroSessions).mockResolvedValue({ success: true });
    vi.mocked(storage.getSettings).mockResolvedValue(defaultSettings);
    vi.mocked(storage.readSettings).mockResolvedValue(settingsRead(defaultSettings));
    configurePlatform({ notifier });
  });

  it('decrements by one second on a normal ~1s tick', () => {
    usePomodoroStore.setState({
      status: 'running',
      currentSessionId: 'sess-1',
      timeRemaining: 100,
      lastTickTime: Date.now() - 1000,
    });

    usePomodoroStore.getState().tick();

    expect(usePomodoroStore.getState().timeRemaining).toBe(99);
  });

  it('catches up by the real elapsed time when the tab was throttled (drift fix)', () => {
    // A backgrounded tab throttles setInterval, so tick() fires late. It must
    // decrement by the seconds that actually elapsed, not a flat -1.
    usePomodoroStore.setState({
      status: 'running',
      currentSessionId: 'sess-1',
      timeRemaining: 100,
      lastTickTime: Date.now() - 5000, // five real seconds since the last tick
    });

    usePomodoroStore.getState().tick();

    expect(usePomodoroStore.getState().timeRemaining).toBe(95);
  });

  it('is a no-op when less than a second has elapsed', () => {
    usePomodoroStore.setState({
      status: 'running',
      currentSessionId: 'sess-1',
      timeRemaining: 100,
      lastTickTime: Date.now() - 400,
    });

    usePomodoroStore.getState().tick();

    expect(usePomodoroStore.getState().timeRemaining).toBe(100);
  });

  it('does nothing when the timer is not running', () => {
    usePomodoroStore.setState({
      status: 'paused',
      timeRemaining: 100,
      lastTickTime: Date.now() - 5000,
    });

    usePomodoroStore.getState().tick();

    expect(usePomodoroStore.getState().timeRemaining).toBe(100);
  });

  // tick() completes the session whenever the time is up, so a failure that leaves the timer
  // running re-enters it a second later — one toast per second, forever, session never saved.
  it('stops the timer when completing the session fails, instead of retrying every tick', async () => {
    vi.mocked(storage.readSettings).mockRejectedValue(new Error('storage unavailable'));
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      timeRemaining: 3,
      totalTime: 25 * 60,
      lastTickTime: Date.now() - 5000,
    });

    usePomodoroStore.getState().tick();
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));

    expect(usePomodoroStore.getState().status).not.toBe('running');

    usePomodoroStore.getState().tick();

    expect(toastError).toHaveBeenCalledTimes(1);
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
      timeRemaining: 1,
      totalTime: 25 * 60,
      lastTickTime: Date.now(),
    });

    await usePomodoroStore.getState().completeSession();

    expect(storage.setPomodoroSessions).toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  // The transition is what stops the tick loop. A throw before it leaves the timer running with
  // the time up, so every later tick completes the same session id and appends it again.
  it('does not append the completed session again when the transition throws', async () => {
    celebrateMock.mockImplementationOnce(() => {
      throw new Error('confetti failed');
    });
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      sessions: [],
      timeRemaining: 3,
      totalTime: 25 * 60,
      lastTickTime: Date.now() - 5000,
    });

    usePomodoroStore.getState().tick();
    await vi.waitFor(() => expect(storage.setPomodoroSessions).toHaveBeenCalledTimes(1));
    await flush();

    usePomodoroStore.getState().tick();
    usePomodoroStore.getState().tick();
    await flush();

    expect(usePomodoroStore.getState().sessions.map((session) => session.id)).toEqual(['sess-1']);
    expect(usePomodoroStore.getState().status).not.toBe('running');
  });

  // Both callers are fire-and-forget, so without this the throw is an unhandled rejection.
  it('logs a throw that lands past the save', async () => {
    celebrateMock.mockImplementationOnce(() => {
      throw new Error('confetti failed');
    });
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      timeRemaining: 1,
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
    vi.mocked(storage.setPomodoroSessions).mockResolvedValue({
      success: false,
      error: { type: 'unknown', message: 'write failed' },
    });
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      sessions: [],
      timeRemaining: 1,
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

  it('completes the session (never negative) when elapsed meets or exceeds what remains', async () => {
    usePomodoroStore.setState({
      status: 'running',
      sessionType: 'work',
      currentSessionId: 'sess-1',
      timeRemaining: 3,
      totalTime: 25 * 60,
      lastTickTime: Date.now() - 5000, // more elapsed than remains
    });

    usePomodoroStore.getState().tick();
    await vi.waitFor(() => expect(storage.setPomodoroSessions).toHaveBeenCalled());
    await flush();

    expect(usePomodoroStore.getState().sessionType).toBe('break');
    expect(usePomodoroStore.getState().timeRemaining).toBe(5 * 60);
  });
});
