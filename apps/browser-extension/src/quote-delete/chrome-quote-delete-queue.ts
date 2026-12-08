import { logger, type QuoteDeleteQueue } from '@cuewise/shared';
import {
  QUOTE_DELETE_CLAIM,
  QUOTE_DELETE_SCHEDULE,
  type QuoteDeleteClaimResponse,
  type QuoteDeleteMessage,
  type QuoteDeleteScheduleResponse,
} from './quote-delete-messages';

function send(message: QuoteDeleteMessage): Promise<unknown> {
  return chrome.runtime.sendMessage(message);
}

function isScheduleAck(reply: unknown): reply is QuoteDeleteScheduleResponse {
  return typeof reply === 'object' && reply !== null && (reply as { ok?: unknown }).ok === true;
}

function isClaimReply(reply: unknown): reply is QuoteDeleteClaimResponse {
  return typeof (reply as { claimed?: unknown } | undefined)?.claimed === 'boolean';
}

export class ChromeQuoteDeleteQueue implements QuoteDeleteQueue {
  private readonly acked = new Map<string, Promise<boolean>>();

  schedule(key: string, ids: readonly string[], dueAt: number): void {
    const acked = send({ type: QUOTE_DELETE_SCHEDULE, key, ids: [...ids], dueAt })
      .then(isScheduleAck)
      .catch((error: unknown) => {
        logger.warn('Could not park a quote delete with the service worker', { error });
        return false;
      });
    this.acked.set(key, acked);
  }

  /** Asks even when parking was never acked: the worker may have stored it before the reply
   * was lost. A worker that never held the key never ran it, so the page owns it. */
  async claim(key: string): Promise<boolean> {
    const acked = await (this.acked.get(key) ?? false);
    this.acked.delete(key);
    const reply = await send({ type: QUOTE_DELETE_CLAIM, key }).catch((error: unknown) => {
      if (acked) {
        throw error;
      }
      return undefined;
    });
    if (!isClaimReply(reply)) {
      if (acked) {
        throw new Error('The service worker did not answer the quote delete claim');
      }
      return true;
    }
    return reply.claimed || !acked;
  }
}
