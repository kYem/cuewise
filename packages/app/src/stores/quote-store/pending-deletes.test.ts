import { getStorage } from '@cuewise/shared';
import { getQuotes, setQuotes } from '@cuewise/storage';
import { quoteFactory } from '@cuewise/test-utils';
import { describe, expect, it, vi } from 'vitest';
import * as deletes from './delete-quotes';
import {
  ABANDONED_AFTER_MS,
  finishAbandonedQuoteDeletes,
  PENDING_QUOTE_DELETES_KEY,
  parkQuoteDelete,
  unparkQuoteDelete,
} from './pending-deletes';

const DUE_AT = 10_000;

async function storedIds(): Promise<string[]> {
  return (await getQuotes()).map((q) => q.id);
}

async function parkedKeys(): Promise<string[]> {
  return Object.keys(
    (await getStorage().get<Record<string, unknown>>(PENDING_QUOTE_DELETES_KEY, 'local')) ?? {}
  );
}

describe('parked quote deletes', () => {
  it('finishes a delete whose page closed before its window ended', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' }), quoteFactory.build({ id: 'b' })]);
    await parkQuoteDelete('k', ['a'], DUE_AT);

    await finishAbandonedQuoteDeletes(DUE_AT + ABANDONED_AFTER_MS);

    expect(await storedIds()).toEqual(['b']);
    expect(await parkedKeys()).toEqual([]);
  });

  it('leaves a delete whose page may still be counting down', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' })]);
    await parkQuoteDelete('k', ['a'], DUE_AT);

    await finishAbandonedQuoteDeletes(DUE_AT + ABANDONED_AFTER_MS - 1);

    expect(await storedIds()).toEqual(['a']);
    expect(await parkedKeys()).toEqual(['k']);
  });

  it('keeps a delete that failed so the next start retries it', async () => {
    vi.spyOn(deletes, 'deleteQuotes').mockRejectedValueOnce(new Error('quota'));
    await parkQuoteDelete('k', ['a'], DUE_AT);

    await expect(finishAbandonedQuoteDeletes(DUE_AT + ABANDONED_AFTER_MS)).rejects.toThrow('quota');

    expect(await parkedKeys()).toEqual(['k']);
  });

  it('never finishes a delete that was undone', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' })]);
    await parkQuoteDelete('k', ['a'], DUE_AT);

    await expect(unparkQuoteDelete('k')).resolves.toBe(true);
    await finishAbandonedQuoteDeletes(DUE_AT + ABANDONED_AFTER_MS);

    expect(await storedIds()).toEqual(['a']);
  });

  it('reports a delete another page already finished as gone', async () => {
    await parkQuoteDelete('k', ['a'], DUE_AT);
    await finishAbandonedQuoteDeletes(DUE_AT + ABANDONED_AFTER_MS);

    await expect(unparkQuoteDelete('k')).resolves.toBe(false);
  });
});
