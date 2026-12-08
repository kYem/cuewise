import { logger } from '@cuewise/shared';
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

function seed(pending: unknown): Promise<void> {
  return chrome.storage.local.set({ [PENDING_QUOTE_DELETES_KEY]: pending });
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
    await seed({ k: { ids: ['a'], dueAt: DUE_AT } });
    const { runner, deleteQuotes, advanceTo } = setup();
    advanceTo(DUE_AT + WORKER_GRACE_MS);

    await runner.resume();

    expect(deleteQuotes).toHaveBeenCalledWith(['a']);
    expect(await parked()).toEqual({});
  });

  it('keeps a failed parked delete so a live page can still claim it', async () => {
    const logged = vi.spyOn(logger, 'error').mockImplementation(() => {});
    await seed({ k: { ids: ['a'], dueAt: DUE_AT } });
    const { runner, deleteQuotes, advanceTo } = setup();
    deleteQuotes.mockRejectedValue(new Error('quota'));
    advanceTo(DUE_AT + WORKER_GRACE_MS);

    await runner.resume();

    expect(logged).toHaveBeenCalledTimes(1);
    await expect(runner.handle({ type: QUOTE_DELETE_CLAIM, key: 'k' })).resolves.toEqual({
      claimed: true,
    });
  });

  it('waits out the grace period before running a parked delete', async () => {
    const { runner, deleteQuotes, advanceTo } = setup();
    await runner.handle({ type: QUOTE_DELETE_SCHEDULE, key: 'k', ids: ['a'], dueAt: DUE_AT });

    advanceTo(DUE_AT + WORKER_GRACE_MS - 1);
    await vi.advanceTimersByTimeAsync(DUE_AT + WORKER_GRACE_MS - 1);

    expect(deleteQuotes).not.toHaveBeenCalled();
  });

  it('re-arms a delete that is not due yet when a restarted worker resumes', async () => {
    await seed({ k: { ids: ['a'], dueAt: DUE_AT } });
    const { runner, deleteQuotes, advanceTo } = setup();

    await runner.resume();
    expect(deleteQuotes).not.toHaveBeenCalled();
    advanceTo(DUE_AT + WORKER_GRACE_MS);
    await vi.advanceTimersByTimeAsync(DUE_AT + WORKER_GRACE_MS);

    expect(deleteQuotes).toHaveBeenCalledWith(['a']);
  });

  it('runs only the overdue deletes and keeps the rest parked', async () => {
    await seed({ due: { ids: ['a'], dueAt: 0 }, later: { ids: ['b'], dueAt: DUE_AT } });
    const { runner, deleteQuotes, advanceTo } = setup();
    advanceTo(WORKER_GRACE_MS);

    await runner.runOverdue();

    expect(deleteQuotes.mock.calls).toEqual([[['a']]]);
    expect(await parked()).toEqual({ later: { ids: ['b'], dueAt: DUE_AT } });
  });

  it('keeps both of two deletes parked at the same time', async () => {
    const { runner } = setup();

    await Promise.all([
      runner.handle({ type: QUOTE_DELETE_SCHEDULE, key: 'k1', ids: ['a'], dueAt: DUE_AT }),
      runner.handle({ type: QUOTE_DELETE_SCHEDULE, key: 'k2', ids: ['b'], dueAt: DUE_AT }),
    ]);

    expect(Object.keys((await parked()) as object).sort()).toEqual(['k1', 'k2']);
  });

  it('answers a claim made mid-run only after the run has finished', async () => {
    await seed({ k: { ids: ['a'], dueAt: 0 } });
    const { runner, deleteQuotes, advanceTo } = setup();
    let finishDelete: () => void = () => undefined;
    deleteQuotes.mockReturnValue(
      new Promise((resolve) => {
        finishDelete = () => resolve(undefined);
      })
    );
    advanceTo(WORKER_GRACE_MS);

    const run = runner.runOverdue();
    const claim = runner.handle({ type: QUOTE_DELETE_CLAIM, key: 'k' });
    await vi.waitFor(() => expect(deleteQuotes).toHaveBeenCalled());
    finishDelete();
    await run;

    await expect(claim).resolves.toEqual({ claimed: false });
  });
});
