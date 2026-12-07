import { logger } from '@cuewise/shared';
import { getSettings } from '@cuewise/storage';
import { readWorkSessionEnd } from '../stores/pomodoro-session-end';

/** When new-mail alerts may resume, or null when they need not wait. */
export async function inboxHoldUntil(now: number): Promise<number | null> {
  try {
    if (!(await getSettings()).inboxHoldDuringFocus) {
      return null;
    }
    return await readWorkSessionEnd(now);
  } catch (error) {
    logger.warn('Could not read the Pomodoro timer; inbox alerts are not held', { error });
    return null;
  }
}
