import { describe, expect, it } from 'vitest';
import { latestShipped, RELEASE_NOTES, whatsNewAction } from './whats-new';

const latestVersion = '1.32';
const announce = true;

describe('whatsNewAction', () => {
  it('announces the release to an existing user who saw an older one', () => {
    expect(
      whatsNewAction({ seenVersion: '1.31', hasSeenOnboarding: true, latestVersion, announce })
    ).toBe('show');
  });

  it('announces the first release to an existing user who predates the notice', () => {
    expect(
      whatsNewAction({ seenVersion: null, hasSeenOnboarding: true, latestVersion, announce })
    ).toBe('show');
  });

  it('records a fresh install as up to date without announcing', () => {
    expect(
      whatsNewAction({ seenVersion: null, hasSeenOnboarding: false, latestVersion, announce })
    ).toBe('record');
  });

  it('marks an unflagged release seen without announcing it', () => {
    expect(
      whatsNewAction({
        seenVersion: '1.31',
        hasSeenOnboarding: true,
        latestVersion,
        announce: false,
      })
    ).toBe('record');
  });

  it('stays quiet once the release is seen', () => {
    expect(
      whatsNewAction({
        seenVersion: latestVersion,
        hasSeenOnboarding: true,
        latestVersion,
        announce,
      })
    ).toBe('none');
  });

  it('stays quiet when this device has seen a newer release', () => {
    expect(
      whatsNewAction({ seenVersion: '1.33', hasSeenOnboarding: true, latestVersion, announce })
    ).toBe('none');
  });

  it('compares versions by number, so 1.10 is newer than 1.9', () => {
    expect(
      whatsNewAction({
        seenVersion: '1.9',
        hasSeenOnboarding: true,
        latestVersion: '1.10',
        announce,
      })
    ).toBe('show');
  });
});

describe('latestShipped', () => {
  it('skips a release that has no date yet, since the release page hides it', () => {
    const shipped = { version: '1.31', headline: 'Shipped', date: 'December 7, 2026' } as const;
    const upcoming = { version: '1.32', headline: 'Upcoming' } as const;

    expect(
      latestShipped([
        { ...upcoming, items: [] },
        { ...shipped, items: [] },
      ]).version
    ).toBe('1.31');
  });
});

describe('RELEASE_NOTES', () => {
  it('lists releases newest first, so the notice announces the latest', () => {
    const versions = RELEASE_NOTES.map((release) => release.version);
    const sorted = [...versions].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    expect(versions).toEqual(sorted);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it('dates every release except possibly the unreleased top one', () => {
    expect(RELEASE_NOTES.slice(1).every((release) => release.date !== undefined)).toBe(true);
  });
});
