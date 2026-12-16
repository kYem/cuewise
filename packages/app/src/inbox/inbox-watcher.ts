import {
  getStorage,
  type InboxAction,
  type InboxNotice,
  type InboxProviderId,
  type InboxSoundType,
  type InboxSource,
  type KeyValueStore,
  logger,
  type Notifier,
  type SchedulerHost,
  type UnreadTotal,
} from '@cuewise/shared';
import { getSettings } from '@cuewise/storage';

export type InboxSound = Exclude<InboxSoundType, 'none'>;

export const INBOX_WAKE_ID = 'inbox-poll';
const INBOX_ACTIVE_POLL_MS = 60_000;
const INBOX_IDLE_POLL_MS = 15 * 60_000;
const FAILED_POLLS_KEY = 'inboxFailedPolls';
const NOTIFICATION_PREFIX = 'inbox:';
// Only a summary across several inboxes; a one-inbox summary is `inbox:<provider>:summary`.
const SUMMARY_NOTIFICATION_ID = `${NOTIFICATION_PREFIX}summary`;
const MAX_SINGLE_NOTIFICATIONS = 3;
// A source with nothing connected is asked this rarely; connecting from settings clears it.
const NOT_CONNECTED_BACKOFF_MS = 30 * 60_000;
/** The newest emails kept for the new-tab widget. */
export const INBOX_RECENT_KEPT = 5;

/** Absent until the first poll after connecting, which only records what is already there. */
export type InboxWatchState =
  | {
      status: 'watching';
      links: Record<string, string>;
      /** Newest receivedAt ever seen, so an old email re-entering the feed is not news. */
      newestAt: number;
      /** The newest emails, newest first; absent in state saved before the widget existed. */
      recent?: InboxNotice[];
      /** Newest receivedAt when first read: mail up to then was already there, so never new. */
      baselineAt?: number;
      address?: string;
      /** Null where the provider can't tell read from unread; absent in state saved before it was kept. */
      unread?: UnreadTotal | null;
    }
  | {
      status: 'not-connected';
      until: number;
      /** The provider dropped the credentials, which it may report only once. */
      reauth?: true;
    };

type WatchingState = Extract<InboxWatchState, { status: 'watching' }>;

export function inboxStateKey(source: InboxProviderId): string {
  return `inboxWatch:${source}`;
}

function emailNotificationId(source: InboxProviderId, email: InboxNotice): string {
  return `${NOTIFICATION_PREFIX}${source}:${email.id}`;
}

function reauthNotificationId(source: InboxProviderId): string {
  return `${NOTIFICATION_PREFIX}${source}:reauth`;
}

function sourceSummaryId(source: InboxProviderId): string {
  return `${NOTIFICATION_PREFIX}${source}:summary`;
}

export interface InboxPollDeps {
  sources: readonly InboxSource[];
  notifier: Notifier;
  now: () => number;
  storage?: KeyValueStore;
  /** Plays the chosen new-mail sound, once per poll that announced mail. */
  chime?: (sound: InboxSound) => Promise<void>;
}

interface Fresh {
  source: InboxSource;
  emails: InboxNotice[];
}

async function readState(
  storage: KeyValueStore,
  source: InboxProviderId
): Promise<InboxWatchState | null> {
  return storage.get<InboxWatchState>(inboxStateKey(source), 'local');
}

/** Returns the emails that are news, or null while the source is not connected. */
async function pollSource(
  source: InboxSource,
  { notifier, now: clock, storage }: Required<Omit<InboxPollDeps, 'sources' | 'chime'>>
): Promise<InboxNotice[] | null> {
  const state = await readState(storage, source.id);
  const now = clock();
  if (state?.status === 'not-connected' && state.until > now) {
    return null;
  }
  const feed = await source.list();
  // A sign-out reset the state while the list was in flight; writing now would restore it.
  if (state !== null && (await readState(storage, source.id)) === null) {
    return null;
  }
  if (feed.kind !== 'emails') {
    const wasReauth = state?.status === 'not-connected' && state.reauth === true;
    const reauth = feed.kind === 'reauth' || wasReauth;
    if (feed.kind === 'reauth' && !wasReauth) {
      await notifier.notify({ id: reauthNotificationId(source.id), ...source.reauthMessage });
    }
    const idle: InboxWatchState = {
      status: 'not-connected',
      until: now + NOT_CONNECTED_BACKOFF_MS,
      ...(reauth && { reauth: true }),
    };
    await storage.set(inboxStateKey(source.id), idle, 'local');
    return null;
  }
  const { emails, address, unread } = feed;
  const watching = state?.status === 'watching' ? state : null;
  const fresh =
    watching === null
      ? []
      : emails
          .filter(
            (email) =>
              !Object.hasOwn(watching.links, email.id) && email.receivedAt >= watching.newestAt
          )
          .reverse();
  const links = Object.fromEntries(emails.map((email) => [email.id, email.url]));
  const newestAt = Math.max(watching?.newestAt ?? 0, ...emails.map((email) => email.receivedAt));
  const unchanged =
    watching !== null &&
    watching.recent !== undefined &&
    newestAt === watching.newestAt &&
    address === watching.address &&
    watching.unread !== undefined &&
    unread?.count === watching.unread?.count &&
    unread?.more === watching.unread?.more &&
    emails.length === Object.keys(watching.links).length &&
    emails.every((email) => watching.links[email.id] === email.url) &&
    watching.recent.every((kept, index) => kept.threadId === emails[index]?.threadId);
  if (!unchanged) {
    const next: InboxWatchState = {
      status: 'watching',
      links,
      newestAt,
      recent: emails.slice(0, INBOX_RECENT_KEPT),
      baselineAt: watching === null ? newestAt : watching.baselineAt,
      ...(address !== undefined && { address }),
      unread,
    };
    await storage.set(inboxStateKey(source.id), next, 'local');
  }
  return fresh;
}

function senders(emails: InboxNotice[]): string {
  return [...new Set(emails.map((email) => email.sender))].join(', ');
}

async function announce(notifier: Notifier, fresh: Fresh[]): Promise<void> {
  const total = fresh.reduce((sum, { emails }) => sum + emails.length, 0);
  if (total > MAX_SINGLE_NOTIFICATIONS) {
    if (fresh.length === 1) {
      const [{ source, emails }] = fresh;
      await notifier.notify({
        id: sourceSummaryId(source.id),
        title: `${total} new emails in ${source.label}`,
        body: senders(emails),
      });
    } else {
      await notifier.notify({
        id: SUMMARY_NOTIFICATION_ID,
        title: `${total} new emails`,
        body: fresh.map(({ source, emails }) => `${source.label}: ${senders(emails)}`).join('. '),
      });
    }
    return;
  }
  for (const { source, emails } of fresh) {
    for (const email of emails) {
      await notifier.notify({
        id: emailNotificationId(source.id, email),
        title: email.sender,
        body: email.subject,
      });
    }
  }
}

async function chimeIfWanted(
  chime: ((sound: InboxSound) => Promise<void>) | undefined
): Promise<void> {
  if (chime === undefined) {
    return;
  }
  try {
    const sound = (await getSettings()).inboxSound;
    if (sound !== 'none') {
      await chime(sound);
    }
  } catch (error) {
    logger.warn('Could not play the new-mail sound', { error });
  }
}

export type InboxPollOutcome = 'read' | 'failed' | 'not-connected';

/** One poll of every connected inbox, side by side; a failing source never holds up the others. */
export async function pollInboxes(deps: InboxPollDeps): Promise<InboxPollOutcome> {
  const resolved = {
    notifier: deps.notifier,
    now: deps.now,
    storage: deps.storage ?? getStorage(),
  };
  const results = await Promise.allSettled(
    deps.sources.map((source) => pollSource(source, resolved))
  );
  const fresh: Fresh[] = [];
  let connected = false;
  let failed = false;
  results.forEach((result, index) => {
    const source = deps.sources[index];
    if (result.status === 'rejected') {
      failed = true;
      logger.debug('Inbox poll failed; the next wake retries', {
        source: source.id,
        error: result.reason,
      });
    } else if (result.value !== null) {
      connected = true;
      if (result.value.length > 0) {
        fresh.push({ source, emails: result.value });
      }
    }
  });
  if (fresh.length > 0) {
    await announce(deps.notifier, fresh);
    await chimeIfWanted(deps.chime);
  }
  if (connected) {
    return 'read';
  }
  return failed ? 'failed' : 'not-connected';
}

export interface InboxWatchDeps {
  scheduler: SchedulerHost;
  sources: readonly InboxSource[];
  notifier: Notifier;
  /** The host's reading of whether someone is at the machine. */
  isActive: () => boolean | Promise<boolean>;
  now?: () => number;
  chime?: (sound: InboxSound) => Promise<void>;
  /** When a scheduled poll should wait until, e.g. the end of a work session; null to poll. */
  holdUntil?: (now: number) => Promise<number | null>;
}

export interface InboxWatch {
  /** The user or network is back: the next poll comes within a minute, never later than planned. */
  pollSoon(): Promise<void>;
  /** Polls now, then plans the next wake as a fired wake would. */
  checkNow(): Promise<void>;
  /** After a restart, with the wake the scheduler still holds: the watch forgets it otherwise. */
  resume(scheduledAt: number | null): Promise<void>;
}

/**
 * A first poll only records what is already there, so it may run while alerts are held.
 * Resolves whether any inbox is connected, counting a failed poll as not, as pollInboxes does.
 */
async function recordMissingBaselines(
  sources: readonly InboxSource[],
  resolved: Required<Omit<InboxPollDeps, 'sources' | 'chime'>>
): Promise<boolean> {
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      const state = await readState(resolved.storage, source.id);
      if (state === null) {
        return (await pollSource(source, resolved)) !== null;
      }
      return state.status === 'watching';
    })
  );
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      logger.debug('Inbox baseline poll failed; the next wake retries', {
        source: sources[index].id,
        error: result.reason,
      });
    }
  });
  return results.some((result) => result.status === 'fulfilled' && result.value);
}

/** Polls on a one-shot wake that each fire re-arms: every minute while active, else every 15. */
export function startInboxWatch(deps: InboxWatchDeps): InboxWatch {
  const now = deps.now ?? Date.now;
  let dueAt: number | null = null;
  const armAt = async (at: number): Promise<void> => {
    dueAt = at;
    await deps.scheduler.scheduleAt(INBOX_WAKE_ID, new Date(at));
  };
  const arm = (delay: number): Promise<void> => armAt(now() + delay);
  // With nothing connected, a minute's cadence would only wake the host to skip every source.
  const cadence = async (connected: boolean): Promise<number> =>
    connected && (await deps.isActive()) ? INBOX_ACTIVE_POLL_MS : INBOX_IDLE_POLL_MS;
  // Stored, not held in memory: the service worker usually restarts between wakes.
  const retryDelay = async (outcome: InboxPollOutcome): Promise<number> => {
    const storage = getStorage();
    const failures =
      outcome === 'failed' ? ((await storage.get<number>(FAILED_POLLS_KEY, 'local')) ?? 0) + 1 : 0;
    await storage.set(FAILED_POLLS_KEY, failures, 'local');
    if (failures === 0) {
      return cadence(outcome === 'read');
    }
    const backoff = Math.min(INBOX_ACTIVE_POLL_MS * 2 ** (failures - 1), INBOX_IDLE_POLL_MS);
    return (await deps.isActive()) ? backoff : INBOX_IDLE_POLL_MS;
  };

  let polling: Promise<void> | null = null;
  const poll = async (): Promise<void> => {
    let outcome: InboxPollOutcome = 'failed';
    try {
      outcome = await pollInboxes({
        sources: deps.sources,
        notifier: deps.notifier,
        now,
        chime: deps.chime,
      });
    } finally {
      await arm(await retryDelay(outcome));
    }
  };
  // Overlapping checks share one poll, so the same mail is never announced twice.
  const checkNow = async (): Promise<void> => {
    // A fallback wake first: Chrome can stop the worker mid-poll, and only a planned wake revives it.
    await arm(INBOX_IDLE_POLL_MS);
    polling ??= poll().finally(() => {
      polling = null;
    });
    return polling;
  };

  // A held wake doesn't poll a watched source, so mail arriving meanwhile is announced when the hold ends.
  const wake = async (): Promise<void> => {
    const heldUntil = (await deps.holdUntil?.(now())) ?? null;
    if (heldUntil === null) {
      await checkNow();
      return;
    }
    await arm(INBOX_IDLE_POLL_MS);
    const connected = await recordMissingBaselines(deps.sources, {
      notifier: deps.notifier,
      now,
      storage: getStorage(),
    });
    const next = await cadence(connected);
    await armAt(Math.min(heldUntil, now() + next));
  };

  deps.scheduler.onFire(async (id) => {
    if (id === INBOX_WAKE_ID) {
      await wake();
    }
  });

  const pollSoon = async (): Promise<void> => {
    if (dueAt !== null && dueAt <= now() + INBOX_ACTIVE_POLL_MS) {
      return;
    }
    await arm(INBOX_ACTIVE_POLL_MS);
  };

  return {
    pollSoon,
    checkNow,
    resume: async (scheduledAt) => {
      dueAt = scheduledAt;
      if (scheduledAt === null || (await deps.isActive())) {
        await pollSoon();
      }
    },
  };
}

/** The email leaves the list and the total; its link stays, so a late feed can't announce it. */
function withoutEmail(state: WatchingState, email: InboxNotice): WatchingState {
  const listed = state.recent?.some(({ id }) => id === email.id) === true;
  const unread =
    listed && state.unread
      ? { ...state.unread, count: Math.max(0, state.unread.count - 1) }
      : state.unread;
  return {
    ...state,
    unread,
    links: { ...state.links, [email.id]: email.url },
    recent: state.recent?.filter(({ id }) => id !== email.id),
  };
}

/** Applies the action upstream, then drops the email from the list without waiting for a poll. */
export async function actOnInboxEmail(
  source: Pick<InboxSource, 'id' | 'act'>,
  emailId: string,
  action: InboxAction,
  storage: KeyValueStore = getStorage()
): Promise<void> {
  const state = await readState(storage, source.id);
  const email =
    state?.status === 'watching' ? state.recent?.find((e) => e.id === emailId) : undefined;
  if (email === undefined || source.act === undefined) {
    throw new Error(`No email ${emailId} to act on in ${source.id}`);
  }
  await source.act(email, action);
  // Read again: a poll may have saved while the provider answered.
  const latest = await readState(storage, source.id);
  if (latest?.status !== 'watching') {
    return;
  }
  await storage.set(inboxStateKey(source.id), withoutEmail(latest, email), 'local');
}

/** After a connect or disconnect, so the next poll starts from a fresh baseline. */
export async function resetInboxWatch(
  source: InboxProviderId,
  storage: KeyValueStore = getStorage()
): Promise<void> {
  await storage.remove(inboxStateKey(source), 'local');
}

/** Marks a source whose credentials the provider dropped, so the watcher does not announce it. */
export async function markInboxReauth(
  source: InboxProviderId,
  now = Date.now(),
  storage: KeyValueStore = getStorage()
): Promise<void> {
  const state: InboxWatchState = {
    status: 'not-connected',
    until: now + NOT_CONNECTED_BACKOFF_MS,
    reauth: true,
  };
  await storage.set(inboxStateKey(source), state, 'local');
}

export async function inboxNeedsReauth(
  source: InboxProviderId,
  storage: KeyValueStore = getStorage()
): Promise<boolean> {
  const state = await readState(storage, source);
  return state?.status === 'not-connected' && state.reauth === true;
}

export function isInboxNotification(notificationId: string): boolean {
  return notificationId.startsWith(NOTIFICATION_PREFIX);
}

/** The page a clicked notification opens: the email, the reconnect page, or the inbox list. */
export async function inboxNotificationUrl(
  notificationId: string,
  sources: readonly InboxSource[],
  storage: KeyValueStore = getStorage()
): Promise<string | null> {
  const rest = notificationId.slice(NOTIFICATION_PREFIX.length);
  const source = sources.find((candidate) => rest.startsWith(`${candidate.id}:`));
  if (source === undefined) {
    return null;
  }
  if (notificationId === reauthNotificationId(source.id)) {
    return source.reauthUrl;
  }
  const state = await readState(storage, source.id);
  const emailId = rest.slice(source.id.length + 1);
  const link =
    state?.status === 'watching' && Object.hasOwn(state.links, emailId)
      ? state.links[emailId]
      : undefined;
  return link ?? source.listUrl;
}
