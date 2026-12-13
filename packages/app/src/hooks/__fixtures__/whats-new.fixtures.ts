import { LATEST_RELEASE, type Settings } from '@cuewise/shared';

export const SEEN = { whatsNewSeenVersion: LATEST_RELEASE.version, whatsNewShows: null };

export const existingUser: {
  ready: boolean;
  hasSeenOnboarding: boolean;
  seenVersion: string | null;
  shows: Settings['whatsNewShows'];
} = { ready: true, hasSeenOnboarding: true, seenVersion: null, shows: null };
