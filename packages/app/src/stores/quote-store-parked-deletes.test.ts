import { quoteFactory } from '@cuewise/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fresh modules per test: the store finishes parked deletes once per document.
async function loadStore() {
  const pendingDeletes = await import('./quote-store/pending-deletes');
  const { useQuoteStore } = await import('./quote-store');
  const { useToastStore } = await import('./toast-store');
  const { getQuotes, setQuotes } = await import('@cuewise/storage');
  return { pendingDeletes, useQuoteStore, useToastStore, getQuotes, setQuotes };
}

describe('quote store parked deletes', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('finishes a delete a closed page left before loading quotes', async () => {
    const { pendingDeletes, useQuoteStore, setQuotes } = await loadStore();
    await setQuotes([quoteFactory.build({ id: 'a' }), quoteFactory.build({ id: 'b' })]);
    await pendingDeletes.parkQuoteDelete('k', ['a']);

    await useQuoteStore.getState().initialize();

    expect(useQuoteStore.getState().quotes.map((q) => q.id)).toEqual(['b']);
  });

  it('leaves deletes parked after the first load to their own page', async () => {
    const { pendingDeletes, useQuoteStore, getQuotes, setQuotes } = await loadStore();
    await setQuotes([quoteFactory.build({ id: 'a' })]);
    await useQuoteStore.getState().initialize();
    await pendingDeletes.parkQuoteDelete('mine', ['a']);

    await useQuoteStore.getState().initialize();

    expect((await getQuotes()).map((q) => q.id)).toEqual(['a']);
  });

  it('still loads quotes when parked deletes cannot be finished', async () => {
    const { pendingDeletes, useQuoteStore, setQuotes } = await loadStore();
    vi.spyOn(pendingDeletes, 'finishParkedQuoteDeletes').mockRejectedValueOnce(new Error('quota'));
    await setQuotes(quoteFactory.buildList(2));

    await useQuoteStore.getState().initialize();

    expect(useQuoteStore.getState().quotes).toHaveLength(2);
    expect(useQuoteStore.getState().error).toBe(null);
  });

  it('warns when parked deletes cannot be finished', async () => {
    const { pendingDeletes, useQuoteStore, useToastStore } = await loadStore();
    vi.spyOn(pendingDeletes, 'finishParkedQuoteDeletes').mockRejectedValueOnce(new Error('quota'));

    await useQuoteStore.getState().initialize();

    expect(useToastStore.getState().toasts.at(-1)?.message).toBe(
      'Some deleted quotes could not be removed yet'
    );
  });
});
