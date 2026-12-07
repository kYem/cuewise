import {
  configurePlatform,
  type KeyValueStore,
  logger,
  type ObservableKeyValueStore,
  resetPlatform,
  type StorageArea,
} from '@cuewise/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FakeObservableStore,
  type FakeObservableStoreOptions,
  fakeObservableStore,
  settleQueuedWork,
} from './__fixtures__/storage-changes.fixtures';
import {
  createStaleLatch,
  createStorageObserver,
  observableStorage,
  type StorageObserver,
  safeSubscribe,
  sameEntities,
} from './storage-changes';

function storeWith(onChanged?: KeyValueStore['onChanged']): ObservableKeyValueStore {
  return { onChanged } as unknown as ObservableKeyValueStore;
}

describe('observableStorage', () => {
  // Explicit, not inherited: the unconfigured cases below must not depend on whether some other
  // module in this run has already self-registered a backend.
  beforeEach(() => {
    resetPlatform();
  });

  afterEach(() => {
    resetPlatform();
  });

  it('answers null rather than throwing when no storage is configured', () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});

    expect(observableStorage()).toBeNull();
  });

  it('says so when there is no backend at all', () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    observableStorage();

    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('No storage backend to observe'),
      expect.anything()
    );
  });

  it('stays quiet on a backend that simply cannot observe writes', () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    configurePlatform({ storage: storeWith(undefined) });

    expect(observableStorage()).toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('answers the store when it can', () => {
    const store = storeWith(() => () => {});
    configurePlatform({ storage: store });

    expect(observableStorage()).toBe(store);
  });
});

describe('safeSubscribe', () => {
  it('answers null and names the consumer that stopped converging', () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const store = storeWith(() => {
      throw new Error('addListener unavailable');
    });

    expect(safeSubscribe(store, 'settings', () => {})).toBeNull();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('storage changes for settings'),
      expect.anything()
    );
  });

  it('passes the handler through and tears down through the one it was given', () => {
    let torndown = false;
    const handlers: ((keys: string[], area: StorageArea) => void)[] = [];
    const store = storeWith((handler) => {
      handlers.push(handler);
      return () => {
        torndown = true;
      };
    });
    const handler = () => {};

    const unsubscribe = safeSubscribe(store, 'settings', handler);
    unsubscribe?.();

    expect(handlers).toEqual([handler]);
    expect(torndown).toBe(true);
  });

  it('contains a teardown that throws, which React would otherwise take the tree down for', () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const store = storeWith(() => () => {
      throw new Error('removeListener unavailable');
    });

    const unsubscribe = safeSubscribe(store, 'the pomodoro timer', () => {});

    expect(() => unsubscribe?.()).not.toThrow();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('stop observing storage changes for the pomodoro timer'),
      expect.anything()
    );
  });
});

describe('sameEntities', () => {
  it('reports no change for a list that only differs by identity', () => {
    expect(sameEntities([{ id: 'a', text: 'one' }], [{ id: 'a', text: 'one' }])).toBe(true);
  });

  it('reports a change for a value a whole-array write would otherwise clobber', () => {
    expect(sameEntities([{ id: 'a', done: false }], [{ id: 'a', done: true }])).toBe(false);
  });
});

describe('createStorageObserver', () => {
  afterEach(() => {
    resetPlatform();
  });

  /** Subscribes and settles the reconcile pass, so each test counts only what it triggers. */
  async function observing(
    refresh: () => Promise<void>,
    options?: FakeObservableStoreOptions
  ): Promise<{ fake: FakeObservableStore; observer: StorageObserver }> {
    const fake = fakeObservableStore(options);
    configurePlatform({ storage: fake.store });
    const observer = createStorageObserver('goals', ['goals'], refresh);
    await observer.reconcile();
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    return { fake, observer };
  }

  // What recovers a pull that landed between initialize's read and this call; without it that
  // change is never announced to anyone and the store keeps a pre-pull snapshot.
  it('reconciles once on subscribing, with no change announced', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    const refresh = vi.fn().mockResolvedValue(undefined);

    await createStorageObserver('goals', ['goals'], refresh).reconcile();

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it('re-reads when a watched key is written elsewhere', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { fake } = await observing(refresh);

    fake.emit(['goals']);

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
  });

  it('ignores a key it does not watch', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { fake } = await observing(refresh);

    fake.emit(['quotes']);

    await settleQueuedWork();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  // These collections move area with the syncEnabled setting, so an area filter goes deaf on the move.
  it('converges on a watched key announced in either area', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { fake } = await observing(refresh);

    fake.emit(['goals'], 'sync');

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
  });

  it('coalesces a pull burst into one re-read, then one more for what landed mid-read', async () => {
    let release = (): void => {};
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { fake } = await observing(refresh);
    refresh.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        })
    );

    fake.emit(['goals']);
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
    fake.emit(['goals']);
    fake.emit(['goals']);
    expect(refresh).toHaveBeenCalledTimes(2);

    release();

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(3));
  });

  it('names a rejected re-read instead of leaving an unhandled rejection', async () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    const refresh = vi.fn().mockRejectedValue(new Error('storage unreachable'));
    await createStorageObserver('goals', ['goals'], refresh).reconcile();

    fake.emit(['goals']);

    await vi.waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Could not apply goals changed elsewhere'),
        expect.anything()
      )
    );
  });

  // A synchronous throw would otherwise escape into the backend's listener dispatch.
  it('contains a refresh that throws before it returns a promise', async () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    const refresh = vi.fn(() => {
      throw new Error('read threw synchronously');
    });
    await createStorageObserver('goals', ['goals'], refresh).reconcile();

    expect(() => fake.emit(['goals'])).not.toThrow();
    await vi.waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Could not apply goals changed elsewhere'),
        expect.anything()
      )
    );
  });

  it('subscribes once however often initialize runs', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { fake, observer } = await observing(refresh);

    await observer.reconcile();

    expect(fake.subscriberCount).toBe(1);
  });

  it('stops observing a backend the platform replaced', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { fake: first, observer } = await observing(refresh);
    const second = fakeObservableStore();
    configurePlatform({ storage: second.store });

    await observer.reconcile();

    expect(first.subscriberCount).toBe(0);
    expect(second.subscriberCount).toBe(1);
  });

  it('retries a subscribe that failed rather than believing it is observing', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    const refresh = vi.fn().mockResolvedValue(undefined);
    const { fake, observer } = await observing(refresh, { failedSubscribes: 1 });
    expect(fake.subscriberCount).toBe(0);

    await observer.reconcile();
    fake.emit(['goals']);

    await vi.waitFor(() => expect(fake.subscriberCount).toBe(1));
    await vi.waitFor(() => expect(refresh.mock.calls.length).toBeGreaterThan(2));
  });

  // ReminderWidget chains a whole-array write off initialize(); an unawaited reconcile would
  // hand it pre-reconcile state to write back.
  it('resolves reconcile only once the re-read has been applied', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    let applied = false;
    const observer = createStorageObserver('goals', ['goals'], async () => {
      await Promise.resolve();
      applied = true;
    });

    await observer.reconcile();

    expect(applied).toBe(true);
  });

  // Awaiting the pass already running would answer with a read taken before reconcile was asked
  // for — and the caller writes the whole array back from what it then holds.
  it('resolves reconcile after the trailing pass, not the one already running', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    let release = (): void => {};
    let started = 0;
    let applied = 0;
    const observer = createStorageObserver('goals', ['goals'], async () => {
      started += 1;
      if (started === 1) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      } else {
        // The read the caller is waiting on: it must not resume before this lands.
        await settleQueuedWork();
      }
      applied = started;
    });
    observer.subscribe();

    fake.emit(['goals']);
    await vi.waitFor(() => expect(started).toBe(1));
    const settled = observer.reconcile();
    release();
    await settled;

    expect(applied).toBe(2);
  });

  // The record is per-episode, not per-observer: a second load must not be handed the promise the
  // first one already settled.
  it('makes a second reconcile wait for its own re-read', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    let applied = 0;
    const observer = createStorageObserver('goals', ['goals'], async () => {
      await settleQueuedWork();
      applied += 1;
    });

    await observer.reconcile();
    expect(applied).toBe(1);
    await observer.reconcile();

    expect(applied).toBe(2);
  });

  // A pull writing a watched key while the load awaits its reconcile must extend that wait, not
  // replace the promise the load is holding with one nothing settles.
  it('does not orphan a caller when a change lands mid-reconcile', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    let release = (): void => {};
    let started = 0;
    const observer = createStorageObserver('goals', ['goals'], async () => {
      started += 1;
      if (started === 1) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
    });
    observer.subscribe();

    const settled = observer.reconcile();
    await vi.waitFor(() => expect(started).toBe(1));
    fake.emit(['goals']);
    release();

    await expect(
      Promise.race([
        settled.then(() => 'resolved'),
        new Promise((resolve) => setTimeout(() => resolve('hung'), 300)),
      ])
    ).resolves.toBe('resolved');
  });

  it('subscribes without re-reading, so a load can observe before its own first read', async () => {
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    const refresh = vi.fn().mockResolvedValue(undefined);

    createStorageObserver('goals', ['goals'], refresh).subscribe();

    await settleQueuedWork();
    expect(refresh).not.toHaveBeenCalled();
    expect(fake.subscriberCount).toBe(1);
  });

  it('reports a failed re-read as stale, and takes it back on the next good one', async () => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    const fake = fakeObservableStore();
    configurePlatform({ storage: fake.store });
    const refresh = vi.fn().mockRejectedValueOnce(new Error('storage unreachable'));
    const report = { stale: vi.fn(), fresh: vi.fn() };
    const observer = createStorageObserver('goals', ['goals'], refresh, report);

    await observer.reconcile();
    expect(report.stale).toHaveBeenCalledTimes(1);
    expect(report.fresh).not.toHaveBeenCalled();

    refresh.mockResolvedValue(undefined);
    fake.emit(['goals']);

    await vi.waitFor(() => expect(report.fresh).toHaveBeenCalledTimes(1));
  });
});

describe('createStaleLatch', () => {
  it('says it once, however many re-reads fail', () => {
    const warn = vi.fn();
    const latch = createStaleLatch(warn, 'stale');

    latch.stale();
    latch.stale();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('stale');
  });

  it('says it again after a refresh that fixed it', () => {
    const warn = vi.fn();
    const latch = createStaleLatch(warn, 'stale');

    latch.stale();
    latch.fresh();
    latch.stale();

    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('stays quiet on a refresh that never failed', () => {
    const warn = vi.fn();
    const latch = createStaleLatch(warn, 'stale');

    latch.fresh();

    expect(warn).not.toHaveBeenCalled();
  });
});
