import { getStorage } from '@cuewise/shared';
import { getQuotes, setQuotes } from '@cuewise/storage';
import { quoteFactory } from '@cuewise/test-utils';
import { describe, expect, it, vi } from 'vitest';
import * as deletes from './delete-quotes';
import {
  finishParkedQuoteDeletes,
  PENDING_QUOTE_DELETES_KEY,
  parkQuoteDelete,
  unparkQuoteDelete,
} from './pending-deletes';

const DUE_AT = 10_000;
const NONE_OWN: ReadonlySet<string> = new Set();

async function storedIds(): Promise<string[]> {
  return (await getQuotes()).map((q) => q.id);
}

async function parkedKeys(): Promise<string[]> {
  return Object.keys(
    (await getStorage().get<Record<string, unknown>>(PENDING_QUOTE_DELETES_KEY, 'local')) ?? {}
  );
}

describe('parked quote deletes', () => {
  it('finishes every parked delete when a page starts', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' }), quoteFactory.build({ id: 'b' })]);
    await parkQuoteDelete('k', ['a'], DUE_AT);

    await expect(finishParkedQuoteDeletes(NONE_OWN)).resolves.toBe(0);

    expect(await storedIds()).toEqual(['b']);
    expect(await parkedKeys()).toEqual([]);
  });

  it('keeps a delete that failed for the next start while finishing the others', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' }), quoteFactory.build({ id: 'b' })]);
    vi.spyOn(deletes, 'deleteQuotes').mockRejectedValueOnce(new Error('quota'));
    await parkQuoteDelete('failing', ['a'], DUE_AT);
    await parkQuoteDelete('fine', ['b'], DUE_AT);

    await expect(finishParkedQuoteDeletes(NONE_OWN)).resolves.toBe(1);

    expect(await storedIds()).toEqual(['a']);
    expect(await parkedKeys()).toEqual(['failing']);
  });

  it('never finishes a delete that was undone', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' })]);
    await parkQuoteDelete('k', ['a'], DUE_AT);

    await expect(unparkQuoteDelete('k')).resolves.toBe(true);
    await finishParkedQuoteDeletes(NONE_OWN);

    expect(await storedIds()).toEqual(['a']);
  });

  it('reports a delete another page already finished as gone', async () => {
    await parkQuoteDelete('k', ['a'], DUE_AT);
    await finishParkedQuoteDeletes(NONE_OWN);

    await expect(unparkQuoteDelete('k')).resolves.toBe(false);
  });

  it("leaves this page's own parked delete for its timer or Undo", async () => {
    await setQuotes([quoteFactory.build({ id: 'a' })]);
    await parkQuoteDelete('mine', ['a'], DUE_AT);

    await finishParkedQuoteDeletes(new Set(['mine']));

    expect(await storedIds()).toEqual(['a']);
    expect(await parkedKeys()).toEqual(['mine']);
  });
});
