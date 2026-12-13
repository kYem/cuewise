import { WHATS_NEW } from '@cuewise/shared';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useWhatsNew } from './useWhatsNew';

describe('useWhatsNew', () => {
  it('shows the notice to an existing user without writing anything', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ready: true, hasSeenOnboarding: true, seenId: null, updateSettings })
    );

    expect(result.current.isVisible).toBe(true);
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('marks a fresh install as up to date without showing the notice', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ready: true, hasSeenOnboarding: false, seenId: null, updateSettings })
    );

    expect(result.current.isVisible).toBe(false);
    expect(updateSettings).toHaveBeenCalledWith({ whatsNewSeenId: WHATS_NEW.id });
  });

  it('waits for settings to load before deciding', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ready: false, hasSeenOnboarding: false, seenId: null, updateSettings })
    );

    expect(result.current.isVisible).toBe(false);
    expect(updateSettings).not.toHaveBeenCalled();
  });
});
