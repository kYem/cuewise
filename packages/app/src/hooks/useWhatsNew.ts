import { LATEST_RELEASE, type Settings, WHATS_NEW_SHOW_MS, whatsNewAction } from '@cuewise/shared';
import { useEffect, useState } from 'react';

type WhatsNewPatch = Partial<Pick<Settings, 'whatsNewSeenVersion' | 'whatsNewFirstShown'>>;

export interface UseWhatsNewParams {
  ready: boolean;
  hasSeenOnboarding: boolean;
  seenVersion: string | null;
  firstShown: Settings['whatsNewFirstShown'];
  updateSettings: (patch: WhatsNewPatch) => void;
}

const SEEN: WhatsNewPatch = {
  whatsNewSeenVersion: LATEST_RELEASE.version,
  whatsNewFirstShown: null,
};

export function useWhatsNew({
  ready,
  hasSeenOnboarding,
  seenVersion,
  firstShown,
  updateSettings,
}: UseWhatsNewParams) {
  const [dismissed, setDismissed] = useState(false);
  const action = ready
    ? whatsNewAction({
        seenVersion,
        hasSeenOnboarding,
        latestVersion: LATEST_RELEASE.version,
        announce: LATEST_RELEASE.announce === true,
      })
    : 'none';
  const shownAt = firstShown?.version === LATEST_RELEASE.version ? firstShown.at : null;
  const expired = shownAt !== null && Date.now() - shownAt >= WHATS_NEW_SHOW_MS;

  useEffect(() => {
    if (action === 'record' || (action === 'show' && expired)) {
      updateSettings(SEEN);
    } else if (action === 'show' && shownAt === null) {
      updateSettings({ whatsNewFirstShown: { version: LATEST_RELEASE.version, at: Date.now() } });
    }
  }, [action, expired, shownAt, updateSettings]);

  const markSeen = () => {
    setDismissed(true);
    updateSettings(SEEN);
  };

  return { isVisible: action === 'show' && !expired && !dismissed, markSeen };
}
