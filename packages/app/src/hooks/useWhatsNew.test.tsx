import { WHATS_NEW_SHOW_MS } from '@cuewise/shared';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { announcedRelease, existingUser, SEEN } from './__fixtures__/whats-new.fixtures';
import { useWhatsNew } from './useWhatsNew';

const version = announcedRelease.version;
const NOW = new Date('2026-12-14T09:00:00Z').getTime();

afterEach(() => {
  vi.useRealTimers();
});

describe('useWhatsNew', () => {
  it('announces the release to an existing user and records when it first appeared', () => {
    vi.useFakeTimers({ now: NOW });
    const updateSettings = vi.fn();

    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    expect(result.current.unreadRelease).toBe(announcedRelease);
    expect(updateSettings).toHaveBeenCalledWith({ whatsNewFirstShown: { version, at: NOW } });
  });

  it('keeps showing within a week without rewriting when it first appeared', () => {
    vi.useFakeTimers({ now: NOW });
    const updateSettings = vi.fn();
    const firstShown = { version, at: NOW - WHATS_NEW_SHOW_MS + 60_000 };

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, firstShown, updateSettings })
    );

    expect(result.current.unreadRelease).toBe(announcedRelease);
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('retires the announcement a week after it first appeared', () => {
    vi.useFakeTimers({ now: NOW });
    const updateSettings = vi.fn();
    const firstShown = { version, at: NOW - WHATS_NEW_SHOW_MS };

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, firstShown, updateSettings })
    );

    expect(result.current.unreadRelease).toBeNull();
    expect(updateSettings).toHaveBeenCalledWith(SEEN);
  });

  it('starts a fresh week for a new release', () => {
    vi.useFakeTimers({ now: NOW });
    const updateSettings = vi.fn();
    const firstShown = { version: '1.0', at: NOW - 10 * WHATS_NEW_SHOW_MS };

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, firstShown, updateSettings })
    );

    expect(result.current.unreadRelease).toBe(announcedRelease);
    expect(updateSettings).toHaveBeenCalledWith({ whatsNewFirstShown: { version, at: NOW } });
  });

  it('stops announcing and records the release as seen once opened', () => {
    const updateSettings = vi.fn();
    const { result } = renderHook(() => useWhatsNew({ ...existingUser, updateSettings }));

    act(() => result.current.markSeen());

    expect(result.current.unreadRelease).toBeNull();
    expect(updateSettings).toHaveBeenLastCalledWith(SEEN);
  });

  it('records a fresh install as up to date without showing anything', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, hasSeenOnboarding: false, updateSettings })
    );

    expect(result.current.unreadRelease).toBeNull();
    expect(updateSettings).toHaveBeenCalledWith(SEEN);
  });

  it('waits for settings to load before deciding', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, ready: false, updateSettings })
    );

    expect(result.current.unreadRelease).toBeNull();
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('stays quiet and records nothing when no release is announced', () => {
    const updateSettings = vi.fn();

    const { result } = renderHook(() =>
      useWhatsNew({ ...existingUser, release: null, updateSettings })
    );

    expect(result.current.unreadRelease).toBeNull();
    expect(updateSettings).not.toHaveBeenCalled();
  });
});
