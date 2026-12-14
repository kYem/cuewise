import {
  LATEST_RELEASE,
  type Settings,
  WHATS_NEW_MAX_SHOWS,
  type WhatsNewAction,
  whatsNewAction,
} from '@cuewise/shared';
import { useEffect, useState } from 'react';

type WhatsNewPatch = Partial<Pick<Settings, 'whatsNewSeenVersion' | 'whatsNewShows'>>;

export interface UseWhatsNewParams {
  ready: boolean;
  hasSeenOnboarding: boolean;
  seenVersion: string | null;
  shows: Settings['whatsNewShows'];
  updateSettings: (patch: WhatsNewPatch) => void;
}

const SEEN: WhatsNewPatch = { whatsNewSeenVersion: LATEST_RELEASE.version, whatsNewShows: null };

const currentPageLoad: { phase: WhatsNewAction | 'dismissed' | null } = { phase: null };

// On the Mac a page load lasts until the app quits, so the hold also lifts when the window returns.
export function useWhatsNew({
  ready,
  hasSeenOnboarding,
  seenVersion,
  shows,
  updateSettings,
}: UseWhatsNewParams) {
  const [, rerender] = useState(0);
  const phase =
    currentPageLoad.phase ??
    (ready
      ? whatsNewAction({ seenVersion, hasSeenOnboarding, latestVersion: LATEST_RELEASE.version })
      : null);

  useEffect(() => {
    if (currentPageLoad.phase !== null || phase === null) {
      return;
    }
    currentPageLoad.phase = phase;
    if (phase === 'none') {
      return;
    }
    const count = shows?.version === LATEST_RELEASE.version ? shows.count + 1 : 1;
    updateSettings(
      phase === 'record' || count >= WHATS_NEW_MAX_SHOWS
        ? SEEN
        : { whatsNewShows: { version: LATEST_RELEASE.version, count } }
    );
  }, [phase, shows, updateSettings]);

  useEffect(() => {
    const releaseHoldAfterDismiss = () => {
      if (document.visibilityState === 'visible' && currentPageLoad.phase === 'dismissed') {
        currentPageLoad.phase = 'none';
        rerender((n) => n + 1);
      }
    };
    document.addEventListener('visibilitychange', releaseHoldAfterDismiss);
    return () => document.removeEventListener('visibilitychange', releaseHoldAfterDismiss);
  }, []);

  const markSeen = () => {
    currentPageLoad.phase = 'dismissed';
    updateSettings(SEEN);
    rerender((n) => n + 1);
  };

  return {
    isVisible: phase === 'show',
    holdsOtherPrompts: phase === 'show' || phase === 'dismissed',
    markSeen,
  };
}
