import { useEffect, useState } from 'react';

const CONFIRM_WINDOW_MS = 3500;

/** A two-tap guard: the first tap arms it, a second within the window runs `action`. */
export function useTapToConfirm(action: () => void): { confirming: boolean; tap: () => void } {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) {
      return undefined;
    }
    const timeout = setTimeout(() => setConfirming(false), CONFIRM_WINDOW_MS);
    return () => clearTimeout(timeout);
  }, [confirming]);

  const tap = () => {
    if (confirming) {
      setConfirming(false);
      action();
    } else {
      setConfirming(true);
    }
  };
  return { confirming, tap };
}
