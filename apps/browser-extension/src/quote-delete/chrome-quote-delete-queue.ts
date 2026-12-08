import { logger, type QuoteDeleteQueue } from '@cuewise/shared';
import {
  QUOTE_DELETE_CLAIM,
  QUOTE_DELETE_SCHEDULE,
  type QuoteDeleteClaimResponse,
  type QuoteDeleteMessage,
} from './quote-delete-messages';

function send(message: QuoteDeleteMessage): Promise<unknown> {
  return chrome.runtime.sendMessage(message);
}

/** Page side: parks each delete with the service worker, which runs it if the page closes. */
export class ChromeQuoteDeleteQueue implements QuoteDeleteQueue {
  schedule(key: string, ids: string[], dueAt: number): void {
    send({ type: QUOTE_DELETE_SCHEDULE, key, ids, dueAt }).catch((error: unknown) => {
      logger.warn('Could not park a quote delete with the service worker', { error });
    });
  }

  /** An unreachable worker never ran the delete either, so the page keeps it. */
  async claim(key: string): Promise<boolean> {
    try {
      const reply = (await send({ type: QUOTE_DELETE_CLAIM, key })) as
        | QuoteDeleteClaimResponse
        | undefined;
      return reply?.claimed !== false;
    } catch (error) {
      logger.warn('Could not claim a quote delete from the service worker', { error });
      return true;
    }
  }
}
