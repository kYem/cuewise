import { type Settings, WHATS_NEW, WHATS_NEW_MAX_SHOWS, whatsNewAction } from '@cuewise/shared';
import { useEffect, useRef, useState } from 'react';

type WhatsNewPatch = Partial<Pick<Settings, 'whatsNewSeenId' | 'whatsNewShows'>>;

interface UseWhatsNewParams {
  ready: boolean;
  hasSeenOnboarding: boolean;
  seenId: string | null;
  shows: number;
  updateSettings: (patch: WhatsNewPatch) => void;
}

const SEEN: WhatsNewPatch = { whatsNewSeenId: WHATS_NEW.id, whatsNewShows: 0 };

/** Decides once per tab; the notice retires after WHATS_NEW_MAX_SHOWS tabs or when dismissed. */
export function useWhatsNew({
  ready,
  hasSeenOnboarding,
  seenId,
  shows,
  updateSettings,
}: UseWhatsNewParams) {
  const [isVisible, setIsVisible] = useState(false);
  const decided = useRef(false);

  useEffect(() => {
    if (!ready || decided.current) {
      return;
    }
    decided.current = true;
    const action = whatsNewAction({ seenId, hasSeenOnboarding, latestId: WHATS_NEW.id });
    if (action === 'record') {
      updateSettings(SEEN);
    } else if (action === 'show') {
      setIsVisible(true);
      updateSettings(shows + 1 >= WHATS_NEW_MAX_SHOWS ? SEEN : { whatsNewShows: shows + 1 });
    }
  }, [ready, seenId, hasSeenOnboarding, shows, updateSettings]);

  const markSeen = () => {
    updateSettings(SEEN);
    setIsVisible(false);
  };

  return { isVisible, markSeen };
}
