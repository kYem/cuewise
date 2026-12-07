import { useEffect, useRef } from 'react';

/**
 * Calls back when the network comes back. Retry timers back off after a failed fetch, so without
 * this a brief outage can leave a long-open page showing an error or an old reading.
 */
export function useOnReconnect(onReconnect: () => void): void {
  const callbackRef = useRef(onReconnect);
  callbackRef.current = onReconnect;

  useEffect(() => {
    const handle = () => callbackRef.current();
    window.addEventListener('online', handle);
    return () => window.removeEventListener('online', handle);
  }, []);
}
