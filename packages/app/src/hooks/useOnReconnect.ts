import { logger } from '@cuewise/shared';
import { useEffect, useRef } from 'react';

/**
 * Timed refreshes wait out their window or stand down after a failure, so an outage can
 * pin an error.
 */
export function useOnReconnect(onReconnect: () => unknown): void {
  const callbackRef = useRef(onReconnect);
  callbackRef.current = onReconnect;

  useEffect(() => {
    let pending = false;
    const run = () => {
      Promise.resolve()
        .then(() => callbackRef.current())
        .catch((error: unknown) => logger.warn('Refresh after reconnecting failed', { error }));
    };
    // Every open tab hears `online`; only the one in view fetches, the rest once shown.
    const onOnline = () => {
      if (document.hidden) {
        pending = true;
        return;
      }
      run();
    };
    const onVisible = () => {
      if (pending && !document.hidden) {
        pending = false;
        run();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}
