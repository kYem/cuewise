import { logger, type QuoteDeleteQueue } from '@cuewise/shared';
import {
  QUOTE_DELETE_CLAIM,
  QUOTE_DELETE_SCHEDULE,
  type QuoteDeleteMessage,
} from './quote-delete-messages';

function send(message: QuoteDeleteMessage): Promise<unknown> {
  return chrome.runtime.sendMessage(message);
}

function isParkedAck(reply: unknown): boolean {
  return typeof reply === 'object' && reply !== null && (reply as { ok?: unknown }).ok === true;
}

function claimedFrom(reply: unknown): boolean {
  const claimed = (reply as { claimed?: unknown } | undefined)?.claimed;
  if (typeof claimed !== 'boolean') {
    throw new Error('The service worker did not answer the quote delete claim');
  }
  return claimed;
}

/** Page side: parks each delete with the service worker, which runs it if the page closes. */
export class ChromeQuoteDeleteQueue implements QuoteDeleteQueue {
  private readonly parked = new Map<string, Promise<boolean>>();

  schedule(key: string, ids: string[], dueAt: number): void {
    const acked = send({ type: QUOTE_DELETE_SCHEDULE, key, ids, dueAt })
      .then(isParkedAck)
      .catch((error: unknown) => {
        logger.warn('Could not park a quote delete with the service worker', { error });
        return false;
      });
    this.parked.set(key, acked);
  }

  async claim(key: string): Promise<boolean> {
    const parked = this.parked.get(key);
    this.parked.delete(key);
    if (!(await parked)) {
      return true;
    }
    return claimedFrom(await send({ type: QUOTE_DELETE_CLAIM, key }));
  }
}
