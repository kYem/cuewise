import { describe, expect, it } from 'vitest';
import { whatsNewAction } from './whats-new';

const latestId = '2026-12-13';

describe('whatsNewAction', () => {
  it('announces the release to an existing user who has not seen it', () => {
    expect(whatsNewAction({ seenId: '2026-11-01', hasSeenOnboarding: true, latestId })).toBe(
      'show'
    );
  });

  it('announces the first release to an existing user who predates the notice', () => {
    expect(whatsNewAction({ seenId: null, hasSeenOnboarding: true, latestId })).toBe('show');
  });

  it('records a fresh install as up to date without announcing', () => {
    expect(whatsNewAction({ seenId: null, hasSeenOnboarding: false, latestId })).toBe('record');
  });

  it('stays quiet once the release is seen', () => {
    expect(whatsNewAction({ seenId: latestId, hasSeenOnboarding: true, latestId })).toBe('none');
  });

  it('stays quiet when another device already saw a newer release', () => {
    expect(whatsNewAction({ seenId: '2027-01-20', hasSeenOnboarding: true, latestId })).toBe(
      'none'
    );
  });
});
