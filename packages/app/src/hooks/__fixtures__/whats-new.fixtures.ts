import { LATEST_RELEASE } from '@cuewise/shared';
import type { UseWhatsNewParams } from '../useWhatsNew';

export const SEEN = { whatsNewSeenVersion: LATEST_RELEASE.version, whatsNewFirstShown: null };

export const existingUser: Omit<UseWhatsNewParams, 'updateSettings'> = {
  ready: true,
  hasSeenOnboarding: true,
  seenVersion: null,
  firstShown: null,
};
