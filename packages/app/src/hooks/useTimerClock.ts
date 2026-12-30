import { formatTimeRemaining } from '@cuewise/shared';
import { useSecondsLeft } from './useSecondsLeft';

/** What the focus timer's clock shows. Takes the window it is shown in, as useSecondsLeft does. */
export function useTimerClock(shownIn?: Parameters<typeof useSecondsLeft>[0]) {
  const seconds = useSecondsLeft(shownIn);
  return { seconds, label: formatTimeRemaining(seconds) };
}
