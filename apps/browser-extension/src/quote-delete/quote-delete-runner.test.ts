import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QUOTE_DELETE_CLAIM, QUOTE_DELETE_SCHEDULE } from './quote-delete-messages';
import {
  createQuoteDeleteRunner,
  PENDING_QUOTE_DELETES_KEY,
  WORKER_GRACE_MS,
} from './quote-delete-runner';

const DUE_AT = 10_000;

function setup() {
  let now = 0;
  const deleteQuotes = vi.fn(async (_ids: string[]) => undefined);
  const runner = createQuoteDeleteRunner({ deleteQuotes, now: () => now });
  return {
    runner,
    deleteQuotes,
    advanceTo(ms: number) {
      now = ms;
    },
  };
}

async function parked(): Promise<unknown> {
  return (await chrome.storage.local.get(PENDING_QUOTE_DELETES_KEY))[PENDING_QUOTE_DELETES_KEY];
}

describe('createQuoteDeleteRunner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    return () => vi.useRealTimers();
  });

  it('lets the first claim own a parked delete', async () => {
    const { runner } = setup();
    await runner.handle({ type: QUOTE_DELETE_SCHEDULE, key: 'k', ids: ['a'], dueAt: DUE_AT });

    await expect(runner.handle({ type: QUOTE_DELETE_CLAIM, key: 'k' })).resolves.toEqual({
      claimed: true,
    });
    await expect(runner.handle({ type: QUOTE_DELETE_CLAIM, key: 'k' })).resolves.toEqual({
      claimed: false,
    });
  });

  it('runs a delete no page claimed once the grace period ends', async () => {
    const { runner, deleteQuotes, advanceTo } = setup();
    await runner.handle({ type: QUOTE_DELETE_SCHEDULE, key: 'k', ids: ['a'], dueAt: DUE_AT });

    advanceTo(DUE_AT + WORKER_GRACE_MS);
    await vi.advanceTimersByTimeAsync(DUE_AT + WORKER_GRACE_MS);

    expect(deleteQuotes).toHaveBeenCalledWith(['a']);
    expect(await parked()).toEqual({});
    await expect(runner.handle({ type: QUOTE_DELETE_CLAIM, key: 'k' })).resolves.toEqual({
      claimed: false,
    });
  });

  it('never runs a delete a page claimed', async () => {
    const { runner, deleteQuotes, advanceTo } = setup();
    await runner.handle({ type: QUOTE_DELETE_SCHEDULE, key: 'k', ids: ['a'], dueAt: DUE_AT });
    await runner.handle({ type: QUOTE_DELETE_CLAIM, key: 'k' });

    advanceTo(DUE_AT + WORKER_GRACE_MS);
    await vi.advanceTimersByTimeAsync(DUE_AT + WORKER_GRACE_MS);

    expect(deleteQuotes).not.toHaveBeenCalled();
  });

  it('finishes an overdue delete when a restarted worker resumes', async () => {
    await chrome.storage.local.set({
      [PENDING_QUOTE_DELETES_KEY]: { k: { ids: ['a'], dueAt: DUE_AT } },
    });
    const { runner, deleteQuotes, advanceTo } = setup();
    advanceTo(DUE_AT + WORKER_GRACE_MS);

    await runner.resume();

    expect(deleteQuotes).toHaveBeenCalledWith(['a']);
    expect(await parked()).toEqual({});
  });

  it('drops a parked delete that fails rather than retrying it forever', async () => {
    await chrome.storage.local.set({
      [PENDING_QUOTE_DELETES_KEY]: { k: { ids: ['a'], dueAt: DUE_AT } },
    });
    const { runner, deleteQuotes, advanceTo } = setup();
    deleteQuotes.mockRejectedValue(new Error('quota'));
    advanceTo(DUE_AT + WORKER_GRACE_MS);

    await runner.resume();

    expect(await parked()).toEqual({});
  });
});
