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
    const handle = () => {
      Promise.resolve()
        .then(() => callbackRef.current())
        .catch((error: unknown) => logger.warn('Refresh after reconnecting failed', { error }));
    };
    window.addEventListener('online', handle);
    return () => window.removeEventListener('online', handle);
  }, []);
}
