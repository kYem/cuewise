import { WHATS_NEW, WHATS_NEW_MAX_SHOWS } from '@cuewise/shared';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useWhatsNew } from './useWhatsNew';

const existingUser = { ready: true, hasSeenOnboarding: true, seenId: null, shows: 0 };

describe('useWhatsNew', () => {
  it('shows the notice to an existing user and counts the tab', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    expect(result.current.isVisible).toBe(true);
    expect(updateSettings).toHaveBeenCalledWith({ whatsNewShows: 1 });
  });

  it('retires the notice on its last tab while still showing it there', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, shows: WHATS_NEW_MAX_SHOWS - 1, updateSettings })
    );

    expect(result.current.isVisible).toBe(true);
    expect(updateSettings).toHaveBeenCalledWith({ whatsNewSeenId: WHATS_NEW.id, whatsNewShows: 0 });
  });

  it('hides the notice once marked seen', () => {
    const updateSettings = vi.fn();
    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    act(() => result.current.markSeen());

    expect(result.current.isVisible).toBe(false);
    expect(updateSettings).toHaveBeenLastCalledWith({
      whatsNewSeenId: WHATS_NEW.id,
      whatsNewShows: 0,
    });
  });

  it('marks a fresh install as up to date without showing the notice', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, hasSeenOnboarding: false, updateSettings })
    );

    expect(result.current.isVisible).toBe(false);
    expect(updateSettings).toHaveBeenCalledWith({ whatsNewSeenId: WHATS_NEW.id, whatsNewShows: 0 });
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
