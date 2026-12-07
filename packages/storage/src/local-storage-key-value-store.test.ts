import { logger, type StorageArea, toStoredValues, UNREADABLE_VALUE } from '@cuewise/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalStorageKeyValueStore } from './local-storage-key-value-store';

const store = new LocalStorageKeyValueStore();

describe('LocalStorageKeyValueStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sets and gets a JSON value', async () => {
    await store.set('token', 'abc', 'local');

    await expect(store.get<string>('token', 'local')).resolves.toBe('abc');
  });

  it('returns null for a missing key', async () => {
    await expect(store.get('missing', 'local')).resolves.toBeNull();
  });

  it('removes a key', async () => {
    await store.set('temp', 1, 'local');

    await store.remove('temp', 'local');

    await expect(store.get('temp', 'local')).resolves.toBeNull();
  });

  it('estimates usage against a 5MB quota', async () => {
    localStorage.setItem('k', 'v');

    await expect(store.getUsage('local')).resolves.toEqual({ bytesInUse: 2, quota: 5242880 });
  });

  it('getMany returns only the keys that are present', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.set('a', 1, 'local');
    await store.set('c', 3, 'local');

    const result = await store.getMany(['a', 'b', 'c'], 'local');

    expect(result).toEqual(toStoredValues({ a: 1, c: 3 }));
    expect(Object.keys(result ?? {})).not.toContain('b');
  });

  // Absence is the semantic the sparse settings layout rests on, and both shipped adapters must
  // agree on it: a key stored as `null` was written, so it is present, not "never set".
  it('getMany reports a key stored as null as present', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.set('nulled', null, 'local');

    const result = await store.getMany(['nulled', 'missing'], 'local');

    expect(result).toEqual(toStoredValues({ nulled: null }));
    expect(Object.keys(result ?? {})).toEqual(['nulled']);
  });

  // One bad value costs its own key, never the batch: the settings layer defaults that field
  // and keeps the rest, where a null batch would reset every preference on this device.
  it('getMany keeps the readable keys when one value will not parse', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.set('a', 1, 'local');
    localStorage.setItem('corrupt', '{not json');
    await store.set('c', 3, 'local');
    const logged = vi.spyOn(logger, 'error').mockImplementation(() => {});

    const result = await store.getMany(['a', 'corrupt', 'c'], 'local');

    expect(result).toEqual({ ...toStoredValues({ a: 1, c: 3 }), corrupt: UNREADABLE_VALUE });
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('corrupt'), expect.anything());
  });

  // Absence means "never written" to the settings layer, and a raw list read turns it into `[]`
  // that sync would seal as a tombstone — so a value that is there but unreadable is neither.
  it('getMany reports an unreadable value as its own arm, not as absent', async () => {
    const store = new LocalStorageKeyValueStore();
    localStorage.setItem('corrupt', '{not json');
    vi.spyOn(logger, 'error').mockImplementation(() => {});

    const result = await store.getMany(['corrupt', 'missing'], 'local');

    expect(result?.corrupt).toEqual({ readable: false });
    expect(result?.missing).toBeUndefined();
  });

  // A storage that will not answer at all (SecurityError on a locked-down origin) is a failed
  // read, and only that fails the batch — the settings layer must not read it as "never written".
  it('getMany reports a batch it could not read as null', async () => {
    const store = new LocalStorageKeyValueStore();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(logger, 'error').mockImplementation(() => {});

    await expect(store.getMany(['a'], 'local')).resolves.toBeNull();
  });

  it('setMany writes every entry in one call', async () => {
    const store = new LocalStorageKeyValueStore();

    const result = await store.setMany({ a: 1, b: 2 }, 'local');

    expect(result).toEqual({ success: true });
    expect(await store.get('a', 'local')).toBe(1);
    expect(await store.get('b', 'local')).toBe(2);
  });

  it('removeMany deletes every named key and leaves others', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.setMany({ a: 1, b: 2, c: 3 }, 'local');

    await store.removeMany(['a', 'c'], 'local');

    expect(await store.get('a', 'local')).toBeNull();
    expect(await store.get('b', 'local')).toBe(2);
    expect(await store.get('c', 'local')).toBeNull();
  });

  describe('write failure classification', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('classifies a QuotaExceededError as quota_exceeded with key and area', async () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('the quota has been exceeded', 'QuotaExceededError');
      });

      const result = await store.set('goals', ['data'], 'local');

      expect(result).toEqual({
        success: false,
        error: {
          type: 'quota_exceeded',
          message: 'Storage is full — could not save goals. Clear some data to continue.',
          key: 'goals',
          area: 'local',
        },
      });
    });

    it('keeps non-quota write failures as unknown', async () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('security error');
      });

      const result = await store.set('goals', ['data'], 'local');

      expect(result).toMatchObject({ success: false, error: { type: 'unknown' } });
    });
  });
});

// JSON.stringify(undefined) is undefined, which localStorage keeps as the string "undefined" —
// unparseable for every later read, and reported to the caller as a successful write.
describe('LocalStorageKeyValueStore.set with no value', () => {
  it('refuses it instead of poisoning the key', async () => {
    const store = new LocalStorageKeyValueStore();
    vi.spyOn(logger, 'error').mockImplementation(() => {});

    const result = await store.set('poisoned', undefined, 'local');

    expect(result.success).toBe(false);
    expect(localStorage.getItem('poisoned')).toBeNull();
  });
});

describe('LocalStorageKeyValueStore.onChanged', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('reports its own writes, since window.onstorage never fires for the writer', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: { keys: string[]; area: StorageArea }[] = [];
    store.onChanged((keys, area) => seen.push({ keys, area }));

    await store.set('settings.theme', 'dark', 'local');

    expect(seen).toEqual([{ keys: ['settings.theme'], area: 'local' }]);
  });

  it('reports a batch once, not once per key', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await store.setMany({ 'settings.theme': 'dark', 'settings.showClock': true }, 'local');

    expect(seen).toEqual([['settings.theme', 'settings.showClock']]);
  });

  it('reports what a partial batch did land, not nothing', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await store.setMany({ 'settings.theme': 'dark', 'settings.showClock': undefined }, 'local');

    expect(seen).toEqual([['settings.theme']]);
  });

  it('reports the failure that stopped a batch, and stops at it', async () => {
    // A success here would push a setting to the peer with nothing on disk behind it.
    const store = new LocalStorageKeyValueStore();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    const result = await store.setMany(
      { 'settings.theme': undefined, 'settings.showClock': true },
      'local'
    );

    expect(result.success).toBe(false);
    expect(localStorage.getItem('settings.showClock')).toBeNull();
    errorSpy.mockRestore();
  });

  it('says nothing at all when a batch lands nothing', async () => {
    const store = new LocalStorageKeyValueStore();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await store.setMany({ 'settings.theme': undefined }, 'local');

    expect(seen).toEqual([]);
    errorSpy.mockRestore();
  });

  it('does not announce a write that failed', async () => {
    const store = new LocalStorageKeyValueStore();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('the quota has been exceeded', 'QuotaExceededError');
    });

    await store.set('settings.theme', 'dark', 'local');

    expect(seen).toEqual([]);
    errorSpy.mockRestore();
  });

  it('announces the writes that landed even when the batch throws', async () => {
    // writeOne logs its refusal from outside its own try, so a failing logger escapes the loop —
    // and keys already on disk would otherwise be announced to nobody.
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));
    vi.spyOn(logger, 'error').mockImplementation(() => {
      throw new Error('logging is down');
    });

    await expect(store.setMany({ a: 1, bad: undefined }, 'local')).rejects.toThrow(
      'logging is down'
    );

    expect(seen).toEqual([['a']]);
  });

  it('announces the removals that landed even when the batch throws', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.setMany({ a: 1, b: 2 }, 'local');
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));
    let removals = 0;
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      removals += 1;
      if (removals === 2) {
        throw new DOMException('denied', 'SecurityError');
      }
    });
    vi.spyOn(logger, 'error').mockImplementation(() => {
      throw new Error('logging is down');
    });

    await expect(store.removeMany(['a', 'b'], 'local')).rejects.toThrow('logging is down');

    expect(seen).toEqual([['a']]);
  });

  it('reports a removal that failed while still announcing the ones that landed', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.setMany({ a: 1, b: 2 }, 'local');
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    await expect(store.removeMany(['a', 'b'], 'local')).resolves.toBe(false);

    expect(seen).toEqual([['b']]);
    errorSpy.mockRestore();
  });

  it('does not tell a subscriber added mid-notify about the write that added it', async () => {
    const store = new LocalStorageKeyValueStore();
    const late: string[][] = [];
    let subscribed = false;
    store.onChanged(() => {
      if (subscribed) {
        return;
      }
      subscribed = true;
      store.onChanged((keys) => late.push(keys));
    });

    await store.set('settings.theme', 'dark', 'local');
    expect(late).toEqual([]);

    // The next write proves it did subscribe, so an empty `late` above is the snapshot and not a
    // subscription that never happened.
    await store.set('settings.showClock', true, 'local');

    expect(late).toEqual([['settings.showClock']]);
  });

  it('announces a write made from inside a subscriber separately', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    let reentered = false;
    let nested: Promise<unknown> = Promise.resolve();
    store.onChanged((keys) => {
      seen.push(keys);
      if (!reentered) {
        reentered = true;
        nested = store.set('c', 3, 'local');
      }
    });

    await store.setMany({ a: 1, b: 2 }, 'local');

    expect(seen).toEqual([['a', 'b'], ['c']]);
    await nested;
  });

  it('announces each concurrent batch under its own keys', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await Promise.all([
      store.setMany({ a: 1, b: 2 }, 'local'),
      store.setMany({ c: 3, d: 4 }, 'local'),
    ]);

    expect(seen).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('keeps an overlapping batch’s areas apart, so an area filter cannot drop the wrong keys', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: { keys: string[]; area: StorageArea }[] = [];
    store.onChanged((keys, area) => seen.push({ keys, area }));

    await Promise.all([store.setMany({ a: 1 }, 'local'), store.setMany({ b: 2 }, 'sync')]);

    expect(seen).toContainEqual({ keys: ['a'], area: 'local' });
    expect(seen).toContainEqual({ keys: ['b'], area: 'sync' });
  });

  it('says nothing about removing a single key that was never there', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await expect(store.remove('settings.showClock', 'local')).resolves.toBe(true);

    expect(seen).toEqual([]);
  });

  it('reports a removal, which is half the write surface', async () => {
    // Unreported removals mean "Reset to defaults" silently stops propagating.
    const store = new LocalStorageKeyValueStore();
    await store.set('settings.theme', 'dark', 'local');
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await store.remove('settings.theme', 'local');

    expect(seen).toEqual([['settings.theme']]);
  });

  it('says nothing about removing a key that was never there, while still succeeding', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.set('settings.theme', 'dark', 'local');
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await expect(store.removeMany(['settings.theme', 'settings.showClock'], 'local')).resolves.toBe(
      true
    );

    expect(seen).toEqual([['settings.theme']]);
  });

  it('reports a batch removal once, like a batch write', async () => {
    const store = new LocalStorageKeyValueStore();
    await store.setMany({ 'settings.theme': 'dark', 'settings.showClock': true }, 'local');
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await store.removeMany(['settings.theme', 'settings.showClock'], 'local');

    expect(seen).toEqual([['settings.theme', 'settings.showClock']]);
  });

  it('does not fold a concurrent single write into a batch that never wrote it', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    store.onChanged((keys) => seen.push(keys));

    await Promise.all([store.setMany({ a: 1, b: 2 }, 'local'), store.set('c', 3, 'local')]);

    expect(seen).toEqual([['a', 'b'], ['c']]);
  });

  it('stops reporting once unsubscribed', async () => {
    const store = new LocalStorageKeyValueStore();
    const seen: string[][] = [];
    const unsubscribe = store.onChanged((keys) => seen.push(keys));

    unsubscribe();
    await store.set('settings.theme', 'dark', 'local');

    expect(seen).toEqual([]);
  });

  it('keeps notifying the rest when one subscriber throws', async () => {
    const store = new LocalStorageKeyValueStore();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const seen: string[][] = [];
    store.onChanged(() => {
      throw new Error('subscriber exploded');
    });
    store.onChanged((keys) => seen.push(keys));

    await expect(store.set('settings.theme', 'dark', 'local')).resolves.toEqual({ success: true });

    expect(seen).toEqual([['settings.theme']]);
    expect(errorSpy).toHaveBeenCalledWith('A storage change subscriber threw', expect.anything(), {
      keys: ['settings.theme'],
      area: 'local',
    });
    errorSpy.mockRestore();
  });

  it('reports a subscriber that rejects, which the sync catch cannot see', async () => {
    const store = new LocalStorageKeyValueStore();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    store.onChanged(async () => {
      throw new Error('subscriber rejected');
    });

    await store.set('settings.theme', 'dark', 'local');
    await Promise.resolve();

    expect(errorSpy).toHaveBeenCalledWith(
      'A storage change subscriber rejected',
      expect.anything(),
      { keys: ['settings.theme'], area: 'local' }
    );
    errorSpy.mockRestore();
  });

  describe('withLock', () => {
    it('serialises read-modify-write, so a second writer sees the first', async () => {
      const store = new LocalStorageKeyValueStore();
      await store.set('list', [1], 'local');

      // Both read-modify-write the same key with an await between read and write — the shape
      // that loses an entry when it interleaves.
      const append = (value: number) =>
        store.withLock('list', async () => {
          const current = (await store.get<number[]>('list', 'local')) ?? [];
          await Promise.resolve();
          await store.set('list', [...current, value], 'local');
        });

      await Promise.all([append(2), append(3)]);

      expect(await store.get<number[]>('list', 'local')).toEqual([1, 2, 3]);
    });

    it('keeps the chain usable after a section throws', async () => {
      const store = new LocalStorageKeyValueStore();
      const failed = store.withLock('list', async () => {
        throw new Error('boom');
      });

      await expect(failed).rejects.toThrow('boom');
      await expect(store.withLock('list', async () => 'after')).resolves.toBe('after');
    });

    // The chain head keeps a handled copy, so a caller that ignores the returned promise does not
    // leave the rejection unhandled — which in a service worker surfaces as an extension error.
    it('does not leave an unhandled rejection when a fire-and-forget section throws', async () => {
      const store = new LocalStorageKeyValueStore();
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => unhandled.push(reason);
      process.on('unhandledRejection', onUnhandled);

      const ignored = store.withLock('list', async () => {
        throw new Error('boom');
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
      process.off('unhandledRejection', onUnhandled);

      expect(unhandled).toEqual([]);
      await expect(ignored).rejects.toThrow('boom');
    });

    it('does not serialise unrelated names', async () => {
      const store = new LocalStorageKeyValueStore();
      const order: string[] = [];
      let releaseFirst: () => void = () => {};
      let first: Promise<void> = Promise.resolve();
      const held = new Promise<void>((ready) => {
        first = store.withLock(
          'a',
          () =>
            new Promise<void>((resolve) => {
              releaseFirst = () => {
                order.push('a');
                resolve();
              };
              ready();
            })
        );
      });
      await held;

      await store.withLock('b', async () => {
        order.push('b');
      });
      releaseFirst();
      await first;

      // 'b' completed while 'a' was still held: one global lock would have deadlocked here.
      expect(order).toEqual(['b', 'a']);
    });
  });
});
