import {
  type AnnouncedRelease,
  type Settings,
  WHATS_NEW_SHOW_MS,
  whatsNewAction,
} from '@cuewise/shared';
import { useEffect, useState } from 'react';

type WhatsNewPatch = Partial<Pick<Settings, 'whatsNewSeenVersion' | 'whatsNewFirstShown'>>;

export interface UseWhatsNewParams {
  release: AnnouncedRelease | null;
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
  const version = release?.version ?? null;
  const action =
    ready && version !== null
      ? whatsNewAction({ seenVersion, hasSeenOnboarding, announcedVersion: version })
      : 'none';
  const shownAt = firstShown?.version === version ? (firstShown?.at ?? null) : null;
  const expired = shownAt !== null && Date.now() - shownAt >= WHATS_NEW_SHOW_MS;

  useEffect(() => {
    if (version === null) {
      return;
    }
    if (action === 'record' || (action === 'show' && expired)) {
      updateSettings(seen(version));
    } else if (action === 'show' && shownAt === null) {
      updateSettings({ whatsNewFirstShown: { version, at: Date.now() } });
    }
  }, [action, expired, version, shownAt, updateSettings]);

  const markSeen = () => {
    if (version === null) {
      return;
    }
    setDismissed(true);
    updateSettings(seen(version));
  };

  return { unreadRelease: action === 'show' && !expired && !dismissed ? release : null, markSeen };
}
