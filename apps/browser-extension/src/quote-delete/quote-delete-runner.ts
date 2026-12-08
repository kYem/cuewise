import { deleteQuotes } from '@cuewise/app/delete-quotes';
import { logger } from '@cuewise/shared';
import { QUOTE_DELETE_CLAIM, type QuoteDeleteMessage } from './quote-delete-messages';

export const PENDING_QUOTE_DELETES_KEY = 'pendingQuoteDeletes';

/** Past the undo window, so a page timer throttled in a background tab still claims first. */
export const WORKER_GRACE_MS = 5_000;

type PendingDeletes = Record<string, { ids: string[]; dueAt: number }>;

interface RunnerDeps {
  deleteQuotes: (ids: string[]) => Promise<unknown>;
  now: () => number;
}

/** Worker side: keeps parked deletes in storage and runs any no page claimed in time. */
export function createQuoteDeleteRunner(
  deps: RunnerDeps = { deleteQuotes, now: () => Date.now() }
) {
  let tail: Promise<unknown> = Promise.resolve();
  function serially<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task);
    tail = run.catch(() => undefined);
    return run;
  }

  async function read(): Promise<PendingDeletes> {
    const stored = await chrome.storage.local.get(PENDING_QUOTE_DELETES_KEY);
    return (stored[PENDING_QUOTE_DELETES_KEY] ?? {}) as PendingDeletes;
  }

  function write(pending: PendingDeletes): Promise<void> {
    return chrome.storage.local.set({ [PENDING_QUOTE_DELETES_KEY]: pending });
  }

  function armFor(dueAt: number): void {
    setTimeout(
      () => {
        runOverdue().catch((error: unknown) =>
          logger.error('Could not run parked quote deletes', error)
        );
      },
      Math.max(0, dueAt + WORKER_GRACE_MS - deps.now())
    );
  }

  function runOverdue(): Promise<void> {
    return serially(async () => {
      const pending = await read();
      const overdue = Object.entries(pending).filter(
        ([, { dueAt }]) => dueAt + WORKER_GRACE_MS <= deps.now()
      );
      for (const [key, { ids }] of overdue) {
        try {
          await deps.deleteQuotes(ids);
        } catch (error) {
          logger.error('Could not run a parked quote delete', error, { count: ids.length });
        }
        delete pending[key];
      }
      if (overdue.length > 0) {
        await write(pending);
      }
    });
  }

  function schedule(key: string, ids: string[], dueAt: number): Promise<void> {
    return serially(async () => {
      await write({ ...(await read()), [key]: { ids, dueAt } });
      armFor(dueAt);
    });
  }

  function claim(key: string): Promise<boolean> {
    return serially(async () => {
      const pending = await read();
      if (!(key in pending)) {
        return false;
      }
      delete pending[key];
      await write(pending);
      return true;
    });
  }

  /** A worker that slept through a delete's timer finishes it on the next wake. */
  async function resume(): Promise<void> {
    await runOverdue();
    for (const { dueAt } of Object.values(await read())) {
      armFor(dueAt);
    }
  }

  async function handle(msg: QuoteDeleteMessage): Promise<{ claimed: boolean } | { ok: true }> {
    if (msg.type === QUOTE_DELETE_CLAIM) {
      return { claimed: await claim(msg.key) };
    }
    await schedule(msg.key, msg.ids, msg.dueAt);
    return { ok: true };
  }

  return { handle, resume, runOverdue };
}
