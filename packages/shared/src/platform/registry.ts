import type {
  HttpFetch,
  KeyValueStore,
  Notifier,
  QuoteDeleteQueue,
  Scheduler,
  SyncMutationSink,
} from './types';

/**
 * Bootstrap container for the active platform implementations. `configurePlatform`
 * merges — each call overrides only the impls it supplies — so it may run more than
 * once per entry point (e.g. @cuewise/storage self-registers its adapter on import;
 * the app then adds scheduler/notifier). Portable code resolves via the getters.
 */
let scheduler: Scheduler | null = null;
let notifier: Notifier | null = null;
let storage: KeyValueStore | null = null;
let httpFetch: HttpFetch | null = null;
let syncSink: SyncMutationSink | null = null;
let quoteDeletes: QuoteDeleteQueue | null = null;

/** Without a host queue the page is the only owner of its deletes, so it always wins the claim. */
const PAGE_ONLY_DELETES: QuoteDeleteQueue = {
  schedule: () => undefined,
  claim: async () => true,
};

export function configurePlatform(impls: {
  scheduler?: Scheduler;
  notifier?: Notifier;
  storage?: KeyValueStore;
  httpFetch?: HttpFetch;
  // Passing `null` explicitly CLEARS the sink (targeted test reset); omitting the key
  // leaves it untouched, same `!== undefined` merge as the other bindings above.
  syncSink?: SyncMutationSink | null;
  quoteDeletes?: QuoteDeleteQueue;
}): void {
  if (impls.scheduler !== undefined) {
    scheduler = impls.scheduler;
  }
  if (impls.notifier !== undefined) {
    notifier = impls.notifier;
  }
  if (impls.storage !== undefined) {
    storage = impls.storage;
  }
  if (impls.httpFetch !== undefined) {
    httpFetch = impls.httpFetch;
  }
  if (impls.syncSink !== undefined) {
    syncSink = impls.syncSink;
  }
  if (impls.quoteDeletes !== undefined) {
    quoteDeletes = impls.quoteDeletes;
  }
}

export function getScheduler(): Scheduler {
  if (scheduler === null) {
    throw new Error('Scheduler not configured. Call configurePlatform() at startup.');
  }
  return scheduler;
}

export function getNotifier(): Notifier {
  if (notifier === null) {
    throw new Error('Notifier not configured. Call configurePlatform() at startup.');
  }
  return notifier;
}

export function getStorage(): KeyValueStore {
  if (storage === null) {
    throw new Error('Storage not configured. Call configurePlatform() at startup.');
  }
  return storage;
}

/**
 * Throws rather than defaulting to `globalThis.fetch`: a silent default would turn a
 * missing macOS registration into an opaque CSP error at the first request, instead of
 * naming the port that was never configured.
 */
export function getHttpFetch(): HttpFetch {
  if (httpFetch === null) {
    throw new Error('HttpFetch not configured. Call configurePlatform() at startup.');
  }
  return httpFetch;
}

/** Nullable, unlike the getters above — sync is optional, so an unconfigured sink is valid. */
export function getSyncSink(): SyncMutationSink | null {
  return syncSink;
}

export function getQuoteDeleteQueue(): QuoteDeleteQueue {
  return quoteDeletes ?? PAGE_ONLY_DELETES;
}

/** Clear the active implementations. For test isolation. */
export function resetPlatform(): void {
  scheduler = null;
  notifier = null;
  storage = null;
  httpFetch = null;
  syncSink = null;
  quoteDeletes = null;
}
