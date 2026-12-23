import { configurePlatform, getStorage, type KeyValueStore } from '@cuewise/shared';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock(
  './utils/image-preload-cache',
  async () => (await import('./__fixtures__/app-module-stubs')).imagePreloadCacheStub
);
vi.mock(
  './utils/unsplash',
  async () => (await import('./__fixtures__/app-module-stubs')).unsplashStub
);

import { grantWebLocks, installAppRenderStubs } from './__fixtures__/app-render.fixtures';
import App from './App';
import { fakeObservableStore } from './stores/__fixtures__/storage-changes.fixtures';
import { usePomodoroStore } from './stores/pomodoro-store';

const PAGES = ['', 'pomodoro', 'insights', 'quotes', 'goals', 'concepts'];

describe('App pomodoro countdown', () => {
  let revokeWebLocks: () => void;
  let storage: KeyValueStore;

  beforeEach(() => {
    vi.useFakeTimers();
    installAppRenderStubs();
    revokeWebLocks = grantWebLocks();
    storage = getStorage();
    usePomodoroStore.getState().reset();
  });

  afterEach(async () => {
    usePomodoroStore.getState().reset();
    await vi.advanceTimersByTimeAsync(200);
    revokeWebLocks();
    configurePlatform({ storage });
    vi.useRealTimers();
    window.location.hash = '';
  });

  it.each(PAGES)('counts down on page "%s"', async (page) => {
    window.location.hash = page;
    render(<App />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(() => usePomodoroStore.getState().start());
    const { totalTime } = usePomodoroStore.getState();

    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(usePomodoroStore.getState().timeRemaining).toBe(totalTime - 5);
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
});
