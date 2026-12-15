import { describe, expect, it } from 'vitest';
import { whatsNewAction } from './whats-new';

const existingUser = { hasSeenOnboarding: true, announcedVersion: '1.32' };

describe('whatsNewAction', () => {
  it('announces the release to an existing user who saw an older one', () => {
    expect(whatsNewAction({ ...existingUser, seenVersion: '1.31' })).toBe('show');
  });

  it('announces the first release to an existing user who has never seen one', () => {
    expect(whatsNewAction({ ...existingUser, seenVersion: null })).toBe('show');
  });

  it('records a fresh install as up to date without announcing', () => {
    expect(whatsNewAction({ ...existingUser, hasSeenOnboarding: false, seenVersion: null })).toBe(
      'record'
    );
  });

  it('stays quiet once the release is seen', () => {
    expect(whatsNewAction({ ...existingUser, seenVersion: '1.32' })).toBe('none');
  });

  it('stays quiet when this device has seen a newer release', () => {
    expect(whatsNewAction({ ...existingUser, seenVersion: '1.33' })).toBe('none');
  });

  it('compares versions by number, so 1.10 is newer than 1.9', () => {
    expect(whatsNewAction({ ...existingUser, seenVersion: '1.9', announcedVersion: '1.10' })).toBe(
      'show'
    );
  });
});
