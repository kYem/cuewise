import { type Settings, WHATS_NEW, whatsNewAction } from '@cuewise/shared';
import { useCallback, useEffect } from 'react';

interface UseWhatsNewParams {
  ready: boolean;
  hasSeenOnboarding: boolean;
  seenId: string | null;
  updateSettings: (patch: Partial<Pick<Settings, 'whatsNewSeenId'>>) => void;
}

/** The "What's new" notice stays up until the user dismisses it or opens the release page. */
export function useWhatsNew({
  ready,
  hasSeenOnboarding,
  seenId,
  updateSettings,
}: UseWhatsNewParams) {
  const action = ready
    ? whatsNewAction({ seenId, hasSeenOnboarding, latestId: WHATS_NEW.id })
    : 'none';

  const markSeen = useCallback(() => {
    updateSettings({ whatsNewSeenId: WHATS_NEW.id });
  }, [updateSettings]);

  useEffect(() => {
    if (action === 'record') {
      markSeen();
    }
  }, [action, markSeen]);

  return { isVisible: action === 'show', markSeen };
}
