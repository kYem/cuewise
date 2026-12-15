import type { ReleaseNote } from '@cuewise/shared';
import type { UseWhatsNewParams } from '../useWhatsNew';

export const announcedRelease: ReleaseNote = {
  version: '1.32',
  headline: 'Drawn backgrounds',
  date: 'December 21, 2026',
  announce: true,
  items: [],
};

export const SEEN = { whatsNewSeenVersion: announcedRelease.version, whatsNewFirstShown: null };

export const existingUser: Omit<UseWhatsNewParams, 'updateSettings'> = {
  release: announcedRelease,
  ready: true,
  hasSeenOnboarding: true,
  seenVersion: null,
  firstShown: null,
};
