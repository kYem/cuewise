import { describe, expect, it } from 'vitest';
import {
  isQuoteDeleteMessage,
  QUOTE_DELETE_CLAIM,
  QUOTE_DELETE_SCHEDULE,
} from './quote-delete-messages';

describe('isQuoteDeleteMessage', () => {
  it.each([
    { type: QUOTE_DELETE_SCHEDULE, key: 'k', ids: ['a'], dueAt: 1 },
    { type: QUOTE_DELETE_CLAIM, key: 'k' },
  ])('accepts %o', (msg) => {
    expect(isQuoteDeleteMessage(msg)).toBe(true);
  });

  it.each([
    null,
    { type: QUOTE_DELETE_CLAIM },
    { type: QUOTE_DELETE_SCHEDULE, key: 'k', ids: [1], dueAt: 1 },
    { type: QUOTE_DELETE_SCHEDULE, key: 'k', ids: ['a'] },
    { type: 'capture:save', key: 'k' },
  ])('rejects %o', (msg) => {
    expect(isQuoteDeleteMessage(msg)).toBe(false);
  });
});
