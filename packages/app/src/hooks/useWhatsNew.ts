import {
  type ReleaseNote,
  type Settings,
  WHATS_NEW_SHOW_MS,
  whatsNewAction,
} from '@cuewise/shared';
import { useEffect, useState } from 'react';

type WhatsNewPatch = Partial<Pick<Settings, 'whatsNewSeenVersion' | 'whatsNewFirstShown'>>;

export interface UseWhatsNewParams {
  release: ReleaseNote;
  ready: boolean;
  hasSeenOnboarding: boolean;
  seenVersion: string | null;
  firstShown: Settings['whatsNewFirstShown'];
  updateSettings: (patch: WhatsNewPatch) => void;
}

const seen = (version: string): WhatsNewPatch => ({
  whatsNewSeenVersion: version,
  whatsNewFirstShown: null,
});

export function useWhatsNew({
  release,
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
        latestVersion: release.version,
        announce: release.announce === true,
      })
    : 'none';
  const shownAt = firstShown?.version === release.version ? firstShown.at : null;
  const expired = shownAt !== null && Date.now() - shownAt >= WHATS_NEW_SHOW_MS;

  useEffect(() => {
    if (action === 'record' || (action === 'show' && expired)) {
      updateSettings(seen(release.version));
    } else if (action === 'show' && shownAt === null) {
      updateSettings({ whatsNewFirstShown: { version: release.version, at: Date.now() } });
    }
  }, [action, expired, release.version, shownAt, updateSettings]);

  const markSeen = () => {
    setDismissed(true);
    updateSettings(seen(release.version));
  };

  return { isVisible: action === 'show' && !expired && !dismissed, markSeen };
}
