import {
  getStorage,
  type KeyValueStore,
  logger,
  type Notifier,
  type SchedulerHost,
} from '@cuewise/shared';
import {
  type InboxNotice,
  type InboxProviderId,
  InboxReauthRequiredError,
  type InboxSource,
} from './inbox-source';

export const INBOX_WAKE_ID = 'inbox-poll';
export const INBOX_ACTIVE_POLL_MS = 60_000;
export const INBOX_IDLE_POLL_MS = 15 * 60_000;
const NOTIFICATION_PREFIX = 'inbox:';
const SUMMARY_NOTIFICATION_ID = `${NOTIFICATION_PREFIX}summary`;
const MAX_SINGLE_NOTIFICATIONS = 3;
// A source with nothing connected is asked this rarely; connecting from settings clears it.
const NOT_CONNECTED_BACKOFF_MS = 30 * 60_000;

/** Absent until the first poll after connecting, which only records what is already there. */
export type InboxWatchState =
  | {
      status: 'watching';
      seen: string[];
      /** Newest receivedAt ever seen, so an old email re-entering the feed is not news. */
      newestAt: number;
      links: Record<string, string>;
    }
  | { status: 'not-connected'; until: number };

function stateKey(source: InboxProviderId): string {
  return `inboxWatch:${source}`;
}

function emailNotificationId(source: InboxProviderId, email: InboxNotice): string {
  return `${NOTIFICATION_PREFIX}${source}:${email.id}`;
}

function reauthNotificationId(source: InboxProviderId): string {
  return `${NOTIFICATION_PREFIX}${source}:reauth`;
}

export interface InboxPollDeps {
  sources: readonly InboxSource[];
  notifier: Notifier;
  now: () => number;
  storage?: KeyValueStore;
}

interface Fresh {
  source: InboxSource;
  emails: InboxNotice[];
}

async function readState(
  storage: KeyValueStore,
  source: InboxProviderId
): Promise<InboxWatchState | null> {
  return storage.get<InboxWatchState>(stateKey(source), 'local');
}

/** The feed, or null when nothing is connected; dropped credentials are announced once. */
async function readFeed(source: InboxSource, notifier: Notifier): Promise<InboxNotice[] | null> {
  try {
    return await source.list();
  } catch (error) {
    if (!(error instanceof InboxReauthRequiredError)) {
      throw error;
    }
    await notifier.notify({ id: reauthNotificationId(source.id), ...source.reauthMessage });
    return null;
  }
}

/** Polls one source and records what it holds; returns the emails that are news. */
async function pollSource(
  source: InboxSource,
  deps: InboxPollDeps,
  storage: KeyValueStore
): Promise<InboxNotice[]> {
  const state = await readState(storage, source.id);
  const now = deps.now();
  if (state?.status === 'not-connected' && state.until > now) {
    return [];
  }
  const emails = await readFeed(source, deps.notifier);
  if (emails === null) {
    const idle: InboxWatchState = {
      status: 'not-connected',
      until: now + NOT_CONNECTED_BACKOFF_MS,
    };
    await storage.set(stateKey(source.id), idle, 'local');
    return [];
  }
  const watching = state?.status === 'watching' ? state : null;
  const known = new Set(watching?.seen ?? []);
  const fresh =
    watching === null
      ? []
      : emails
          .filter((email) => !known.has(email.id) && email.receivedAt >= watching.newestAt)
          .reverse();
  const links: Record<string, string> = {};
  for (const email of emails) {
    links[emailNotificationId(source.id, email)] = email.url;
  }
  const next: InboxWatchState = {
    status: 'watching',
    seen: emails.map((email) => email.id),
    newestAt: Math.max(watching?.newestAt ?? 0, ...emails.map((email) => email.receivedAt)),
    links,
  };
  await storage.set(stateKey(source.id), next, 'local');
  return fresh;
}

function summaryBody(fresh: Fresh[]): string {
  const senders = (emails: InboxNotice[]) =>
    [...new Set(emails.map((email) => email.sender))].join(', ');
  if (fresh.length === 1) {
    return senders(fresh[0].emails);
  }
  return fresh.map(({ source, emails }) => `${source.label}: ${senders(emails)}`).join('. ');
}

async function announce(notifier: Notifier, fresh: Fresh[]): Promise<void> {
  const total = fresh.reduce((sum, { emails }) => sum + emails.length, 0);
  if (total > MAX_SINGLE_NOTIFICATIONS) {
    const where = fresh.length === 1 ? ` in ${fresh[0].source.label}` : '';
    await notifier.notify({
      id: SUMMARY_NOTIFICATION_ID,
      title: `${total} new emails${where}`,
      body: summaryBody(fresh),
    });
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

/** One poll of every connected inbox; a failing source never holds up the others. */
export async function pollInboxes(deps: InboxPollDeps): Promise<void> {
  const storage = deps.storage ?? getStorage();
  const fresh: Fresh[] = [];
  for (const source of deps.sources) {
    try {
      const emails = await pollSource(source, deps, storage);
      if (emails.length > 0) {
        fresh.push({ source, emails });
      }
    } catch (error) {
      logger.debug('Inbox poll failed; the next wake retries', { source: source.id, error });
    }
  }
  if (fresh.length > 0) {
    await announce(deps.notifier, fresh);
  }
}

export interface InboxWatchDeps {
  scheduler: SchedulerHost;
  sources: readonly InboxSource[];
  notifier: Notifier;
  /** The host's reading of whether someone is at the machine. */
  isActive: () => boolean | Promise<boolean>;
  now?: () => number;
}

export interface InboxWatch {
  /** Someone is at the machine: the next poll comes within a minute, never later than planned. */
  userActive(): Promise<void>;
}

/** Polls on a one-shot wake that each fire re-arms: every minute while active, else every 15. */
export function startInboxWatch(deps: InboxWatchDeps): InboxWatch {
  const now = deps.now ?? Date.now;
  let dueAt: number | null = null;
  const arm = async (delay: number): Promise<void> => {
    dueAt = now() + delay;
    await deps.scheduler.scheduleAt(INBOX_WAKE_ID, new Date(dueAt));
  };

  deps.scheduler.onFire(async (id) => {
    if (id !== INBOX_WAKE_ID) {
      return;
    }
    dueAt = null;
    try {
      await pollInboxes({ sources: deps.sources, notifier: deps.notifier, now });
    } catch (error) {
      logger.debug('Inbox announce failed; the next wake retries', { error });
    } finally {
      const active = await deps.isActive();
      await arm(active ? INBOX_ACTIVE_POLL_MS : INBOX_IDLE_POLL_MS);
    }
  });

  return {
    userActive: async () => {
      if (dueAt !== null && dueAt <= now() + INBOX_ACTIVE_POLL_MS) {
        return;
      }
      await arm(INBOX_ACTIVE_POLL_MS);
    },
  };
}

/** After a connect or disconnect: the next poll runs now-ish and starts from a fresh baseline. */
export async function resetInboxWatch(
  source: InboxProviderId,
  storage: KeyValueStore = getStorage()
): Promise<void> {
  await storage.remove(stateKey(source), 'local');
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
  if (notificationId === SUMMARY_NOTIFICATION_ID) {
    return sources.length === 1 ? sources[0].listUrl : null;
  }
  const source = sources.find((candidate) => rest.startsWith(`${candidate.id}:`));
  if (source === undefined) {
    return null;
  }
  if (notificationId === reauthNotificationId(source.id)) {
    return source.reauthUrl;
  }
  const state = await readState(storage, source.id);
  return (state?.status === 'watching' ? state.links[notificationId] : undefined) ?? source.listUrl;
}
