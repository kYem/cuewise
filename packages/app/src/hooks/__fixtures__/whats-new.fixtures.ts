import type { AnnouncedRelease } from '@cuewise/shared';
import type { UseWhatsNewParams } from '../useWhatsNew';

export const announcedRelease: AnnouncedRelease = {
  version: '1.32',
  headline: 'Drawn backgrounds',
};

export const SEEN = { whatsNewSeenVersion: announcedRelease.version, whatsNewFirstShown: null };

export const existingUser: Omit<UseWhatsNewParams, 'updateSettings'> = {
  release: announcedRelease,
  ready: true,
  hasSeenOnboarding: true,
  seenVersion: null,
  firstShown: null,
};
