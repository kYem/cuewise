import { configurePlatform, getStorage, type KeyValueStore } from '@cuewise/shared';
import { getPomodoroSessionsRaw, setPomodoroSessionsRaw } from '@cuewise/storage';
import { pomodoroFactory } from '@cuewise/test-utils/factories';
import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  './utils/image-preload-cache',
  async () => (await import('./__fixtures__/app-module-stubs')).imagePreloadCacheStub
);
vi.mock(
  './utils/unsplash',
  async () => (await import('./__fixtures__/app-module-stubs')).unsplashStub
);

import { installAppRenderStubs } from './__fixtures__/app-render.fixtures';
import App from './App';
import { fakeObservableStore } from './stores/__fixtures__/storage-changes.fixtures';
import { useCelebrationStore } from './stores/celebration-store';
import { usePomodoroStore } from './stores/pomodoro-store';

const PAGES = ['', 'pomodoro', 'insights', 'quotes', 'goals', 'concepts'];
const SECONDS_LEFT = 5;

function startNearTheEnd() {
  usePomodoroStore.getState().start();
  usePomodoroStore.setState({ timeRemaining: SECONDS_LEFT });
}

describe('App pomodoro countdown', () => {
  let removeLockManager: () => void;
  let storage: KeyValueStore;

  beforeEach(() => {
    vi.useFakeTimers();
    installAppRenderStubs();
    removeLockManager = installLockManagerMock();
    storage = getStorage();
    usePomodoroStore.getState().reset();
    usePomodoroStore.setState({ sessionType: 'work', consecutiveWorkSessions: 0 });
    useCelebrationStore.getState().dismiss();
  });

  afterEach(async () => {
    usePomodoroStore.getState().reset();
    await vi.advanceTimersByTimeAsync(200);
    removeLockManager();
    configurePlatform({ storage });
    vi.useRealTimers();
    window.location.hash = '';
  });

  it.each(PAGES)('finishes the timer on page "%s"', async (page) => {
    window.location.hash = page;
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(startNearTheEnd);

    await act(() => vi.advanceTimersByTimeAsync(SECONDS_LEFT * 1000 + 500));

    expect(usePomodoroStore.getState().sessionType).toBe('break');
  });

  it('finishes the moment the time is up, not at the next check', async () => {
    usePomodoroStore.setState({
      status: 'running',
      currentSessionId: 'session-1',
      timeRemaining: 10,
      totalTime: 25 * 60,
      lastTickTime: Date.now() - 500,
    });
    render(<App />);

    await act(() => vi.advanceTimersByTimeAsync(9_600));

    expect(usePomodoroStore.getState().sessionType).toBe('break');
  });

  it('finishes a timer that ran out while the computer slept', async () => {
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(() => usePomodoroStore.getState().start());
    await act(() => vi.advanceTimersByTimeAsync(0));

    vi.setSystemTime(Date.now() + 60 * 60 * 1000);
    await act(() => vi.advanceTimersByTimeAsync(1_100));

    expect(usePomodoroStore.getState().sessionType).toBe('break');
  });

  it.each(['', 'pomodoro'])('shows the time counting down on page "%s"', async (page) => {
    window.location.hash = page;
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(() => usePomodoroStore.getState().start());

    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(screen.getAllByText('24:55').length).toBeGreaterThan(0);
  });

  it('celebrates a work session that ends while the page is open', async () => {
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(startNearTheEnd);

    await act(() => vi.advanceTimersByTimeAsync(SECONDS_LEFT * 1000 + 100));

    expect(useCelebrationStore.getState().active).not.toBeNull();
  });

  it('saves nothing while the timer counts down', async () => {
    window.location.hash = 'pomodoro';
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(() => usePomodoroStore.getState().start());
    await act(() => vi.advanceTimersByTimeAsync(0));
    const save = vi.mocked(chrome.storage.local.set);
    save.mockClear();

    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(save).not.toHaveBeenCalledWith(
      expect.objectContaining({ pomodoroState: expect.anything() })
    );
  });

  it.each(PAGES)('picks up another tab\'s timer change on page "%s"', async (page) => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    const rehydrate = vi.spyOn(usePomodoroStore.persist, 'rehydrate').mockResolvedValue(undefined);
    window.location.hash = page;
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));

    fake.emit(['pomodoroState']);

    expect(rehydrate).toHaveBeenCalledTimes(1);
  });

  it('picks up a session another tab finished', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    const finished = pomodoroFactory.build();
    configurePlatform({ storage });
    await setPomodoroSessionsRaw([finished]);

    fake.emit(['pomodoroSessions']);
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(usePomodoroStore.getState().sessions).toEqual([finished]);
  });

  it.each(PAGES)(
    'does not celebrate a timer that ran out while closed, on page "%s"',
    async (page) => {
      usePomodoroStore.setState({
        status: 'running',
        currentSessionId: 'expired',
        timeRemaining: 60,
        totalTime: 25 * 60,
        lastTickTime: Date.now() - 60 * 60 * 1000,
      });
      window.location.hash = page;
      render(<App />);

      await act(() => vi.advanceTimersByTimeAsync(3000));

      expect(usePomodoroStore.getState().sessionType).toBe('break');
      expect(useCelebrationStore.getState().active).toBeNull();
    }
  );

  it('keeps sessions imported while the timer runs on Insights', async () => {
    window.location.hash = 'insights';
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(() => usePomodoroStore.getState().start());
    const imported = pomodoroFactory.build();
    await setPomodoroSessionsRaw([imported]);
    usePomodoroStore.setState({ timeRemaining: 1 });

    await act(() => vi.advanceTimersByTimeAsync(3000));

    const stored = await getPomodoroSessionsRaw();
    expect(stored).toHaveLength(2);
    expect(stored).toContainEqual(imported);
  });
});
