import { LATEST_RELEASE, WHATS_NEW_MAX_SHOWS } from '@cuewise/shared';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existingUser, SEEN } from './__fixtures__/whats-new.fixtures';

let useWhatsNew: typeof import('./useWhatsNew').useWhatsNew;

beforeEach(async () => {
  vi.resetModules();
  ({ useWhatsNew } = await import('./useWhatsNew'));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const version = LATEST_RELEASE.version;

describe('useWhatsNew', () => {
  it('shows the notice to an existing user and holds other prompts from the first render', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    expect(result.current).toMatchObject({ isVisible: true, holdsOtherPrompts: true });
    expect(updateSettings).toHaveBeenCalledWith({ whatsNewShows: { version, count: 1 } });
  });

  it('counts a tab only once, even as the stored count changes under it', () => {
    const updateSettings = vi.fn();
    const { rerender } = renderHook((props) => useWhatsNew(props), {
      initialProps: { ...existingUser, updateSettings },
    });

    rerender({ ...existingUser, shows: { version, count: 1 }, updateSettings });

    expect(updateSettings).toHaveBeenCalledOnce();
  });

  it('decides once per page load, so returning Home is not a new tab', () => {
    const updateSettings = vi.fn();
    renderHook(() => useWhatsNew({ ...existingUser, updateSettings })).unmount();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, shows: { version, count: 1 }, updateSettings })
    );

    expect(result.current.isVisible).toBe(true);
    expect(updateSettings).toHaveBeenCalledOnce();
  });

  it('lets other prompts back once the user dismisses the notice and returns to the page', () => {
    const updateSettings = vi.fn();
    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));
    act(() => result.current.markSeen());

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current.holdsOtherPrompts).toBe(false);
  });

  it('keeps the notice and the hold when the user only switches tabs', () => {
    const updateSettings = vi.fn();
    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current).toMatchObject({ isVisible: true, holdsOtherPrompts: true });
  });

  it('keeps holding other prompts when the tab is hidden after a dismiss', () => {
    const updateSettings = vi.fn();
    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));
    act(() => result.current.markSeen());
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(result.current.holdsOtherPrompts).toBe(true);
  });

  it('keeps a dismissed notice hidden when the user returns Home', () => {
    const updateSettings = vi.fn();
    const first = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));
    act(() => first.result.current.markSeen());
    first.unmount();

    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    expect(result.current.isVisible).toBe(false);
  });

  it('retires the notice on its last tab while still showing it there', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({
        ...existingUser,
        shows: { version, count: WHATS_NEW_MAX_SHOWS - 1 },
        updateSettings,
      })
    );

    expect(result.current.isVisible).toBe(true);
    expect(updateSettings).toHaveBeenCalledWith(SEEN);
  });

  it("starts the count over for a new release, ignoring the last release's tabs", () => {
    const updateSettings = vi.fn();

    renderHook(() =>
      useWhatsNew({ ...existingUser, shows: { version: '0.1', count: 2 }, updateSettings })
    );

    expect(updateSettings).toHaveBeenCalledWith({ whatsNewShows: { version, count: 1 } });
  });

  it('hides the notice once marked seen but keeps holding other prompts', () => {
    const updateSettings = vi.fn();
    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    act(() => result.current.markSeen());

    expect(result.current).toMatchObject({ isVisible: false, holdsOtherPrompts: true });
    expect(updateSettings).toHaveBeenLastCalledWith(SEEN);
  });

  it('marks a fresh install as up to date without showing the notice', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, hasSeenOnboarding: false, updateSettings })
    );

    expect(result.current).toMatchObject({ isVisible: false, holdsOtherPrompts: false });
    expect(updateSettings).toHaveBeenCalledWith(SEEN);
  });

  it('waits for settings to load before deciding', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, ready: false, updateSettings })
    );

    expect(result.current.isVisible).toBe(false);
    expect(updateSettings).not.toHaveBeenCalled();
  });
});
