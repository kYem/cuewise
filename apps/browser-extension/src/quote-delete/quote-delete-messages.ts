export const QUOTE_DELETE_SCHEDULE = 'quote-delete:schedule';
export const QUOTE_DELETE_CLAIM = 'quote-delete:claim';

export interface QuoteDeleteScheduleMessage {
  type: typeof QUOTE_DELETE_SCHEDULE;
  key: string;
  ids: string[];
  dueAt: number;
}

export interface QuoteDeleteClaimMessage {
  type: typeof QUOTE_DELETE_CLAIM;
  key: string;
}

export type QuoteDeleteMessage = QuoteDeleteScheduleMessage | QuoteDeleteClaimMessage;

export interface QuoteDeleteClaimResponse {
  claimed: boolean;
}

export interface QuoteDeleteScheduleResponse {
  ok: true;
}

export function isQuoteDeleteMessage(msg: unknown): msg is QuoteDeleteMessage {
  if (typeof msg !== 'object' || msg === null) {
    return false;
  }
  const { type, key } = msg as { type?: unknown; key?: unknown };
  if (typeof key !== 'string') {
    return false;
  }
  if (type === QUOTE_DELETE_CLAIM) {
    return true;
  }
  const { ids, dueAt } = msg as { ids?: unknown; dueAt?: unknown };
  return (
    type === QUOTE_DELETE_SCHEDULE &&
    Array.isArray(ids) &&
    ids.every((id) => typeof id === 'string') &&
    typeof dueAt === 'number' &&
    Number.isFinite(dueAt)
  );
}
