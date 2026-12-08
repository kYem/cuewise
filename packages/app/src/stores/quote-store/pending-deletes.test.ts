import { getStorage } from '@cuewise/shared';
import { getQuotes, setQuotes } from '@cuewise/storage';
import { quoteFactory } from '@cuewise/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { parkedKeys } from '../__fixtures__/pending-deletes.fixtures';
import * as deletes from './delete-quotes';
import {
  finishParkedQuoteDeletes,
  PENDING_QUOTE_DELETES_KEY,
  parkQuoteDelete,
  unparkQuoteDelete,
} from './pending-deletes';

async function storedIds(): Promise<string[]> {
  return (await getQuotes()).map((q) => q.id);
}

describe('parked quote deletes', () => {
  it('finishes every parked delete when a page starts', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' }), quoteFactory.build({ id: 'b' })]);
    await parkQuoteDelete('k', ['a']);

    await expect(finishParkedQuoteDeletes()).resolves.toBe(0);

    expect(await storedIds()).toEqual(['b']);
    expect(await parkedKeys()).toEqual([]);
  });

  it('keeps a delete that failed for the next start while finishing the others', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' }), quoteFactory.build({ id: 'b' })]);
    vi.spyOn(deletes, 'deleteQuotes').mockRejectedValueOnce(new Error('quota'));
    await parkQuoteDelete('failing', ['a']);
    await parkQuoteDelete('fine', ['b']);

    await expect(finishParkedQuoteDeletes()).resolves.toBe(1);

    expect(await storedIds()).toEqual(['a']);
    expect(await parkedKeys()).toEqual(['failing']);
  });

  it('never finishes a delete that was undone', async () => {
    await setQuotes([quoteFactory.build({ id: 'a' })]);
    await parkQuoteDelete('k', ['a']);

    await expect(unparkQuoteDelete('k')).resolves.toBe(true);
    await finishParkedQuoteDeletes();

    expect(await storedIds()).toEqual(['a']);
  });

  it('reports a delete another page already finished as gone', async () => {
    await parkQuoteDelete('k', ['a']);
    await finishParkedQuoteDeletes();

    await expect(unparkQuoteDelete('k')).resolves.toBe(false);
  });

  it('fails to park rather than dropping other parked deletes when the read fails', async () => {
    await parkQuoteDelete('other', ['b']);
    vi.spyOn(getStorage(), 'getMany').mockResolvedValueOnce(null);

    await expect(parkQuoteDelete('k', ['a'])).rejects.toThrow(/parked quote deletes/);

    expect(await parkedKeys()).toEqual(['other']);
  });

  it('fails to park when the stored record is unreadable', async () => {
    vi.spyOn(getStorage(), 'getMany').mockResolvedValueOnce({
      [PENDING_QUOTE_DELETES_KEY]: { readable: false },
    });

    await expect(parkQuoteDelete('k', ['a'])).rejects.toThrow(/parked quote deletes/);
  });
});
