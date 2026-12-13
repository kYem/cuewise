import {
  LATEST_RELEASE,
  type Settings,
  WHATS_NEW_MAX_SHOWS,
  type WhatsNewAction,
  whatsNewAction,
} from '@cuewise/shared';
import { useEffect, useState } from 'react';

type WhatsNewPatch = Partial<Pick<Settings, 'whatsNewSeenVersion' | 'whatsNewShows'>>;

interface UseWhatsNewParams {
  ready: boolean;
  hasSeenOnboarding: boolean;
  seenVersion: string | null;
  shows: Settings['whatsNewShows'];
  updateSettings: (patch: WhatsNewPatch) => void;
}

const SEEN: WhatsNewPatch = { whatsNewSeenVersion: LATEST_RELEASE.version, whatsNewShows: null };

// Page-load scope: NewTabPage remounts each time the user returns Home, which is not a new tab.
const pageLoad: { phase: WhatsNewAction | 'dismissed' | null } = { phase: null };

/**
 * Decides once per page load (a new tab, or a Mac app launch) and retires after WHATS_NEW_MAX_SHOWS
 * page loads or when dismissed.
 * `holdsOtherPrompts` stays true once the notice has shown, until the user dismisses it and comes
 * back to the page; on the Mac a page load lasts until the app quits.
 */
export function useWhatsNew({
  ready,
  hasSeenOnboarding,
  seenVersion,
  shows,
  updateSettings,
}: UseWhatsNewParams) {
  const [, rerender] = useState(0);
  const phase =
    pageLoad.phase ??
    (ready
      ? whatsNewAction({ seenVersion, hasSeenOnboarding, latestVersion: LATEST_RELEASE.version })
      : null);

  useEffect(() => {
    if (pageLoad.phase !== null || phase === null) {
      return;
    }
    pageLoad.phase = phase;
    if (phase === 'record') {
      updateSettings(SEEN);
    } else if (phase === 'show') {
      const count = shows?.version === LATEST_RELEASE.version ? shows.count + 1 : 1;
      updateSettings(
        count >= WHATS_NEW_MAX_SHOWS
          ? SEEN
          : { whatsNewShows: { version: LATEST_RELEASE.version, count } }
      );
    }
  }, [phase, shows, updateSettings]);

  useEffect(() => {
    const releaseHoldAfterDismiss = () => {
      if (document.visibilityState === 'visible' && pageLoad.phase === 'dismissed') {
        pageLoad.phase = 'none';
        rerender((n) => n + 1);
      }
    };
    document.addEventListener('visibilitychange', releaseHoldAfterDismiss);
    return () => document.removeEventListener('visibilitychange', releaseHoldAfterDismiss);
  }, []);

  const markSeen = () => {
    pageLoad.phase = 'dismissed';
    updateSettings(SEEN);
    rerender((n) => n + 1);
  };

  return {
    isVisible: phase === 'show',
    holdsOtherPrompts: phase === 'show' || phase === 'dismissed',
    markSeen,
  };
}
