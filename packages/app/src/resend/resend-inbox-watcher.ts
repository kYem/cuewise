import {
  getStorage,
  type KeyValueStore,
  logger,
  type Notifier,
  RESEND_RECEIVING_URL,
  type ResendNotice,
  type SchedulerHost,
} from '@cuewise/shared';
import { problemCode } from '../utils/problem-code';
import type { ResendInboxApi } from './resend-inbox-host';

export const RESEND_INBOX_WAKE_ID = 'resend-inbox-poll';
export const RESEND_INBOX_ACTIVE_POLL_MS = 60_000;
export const RESEND_INBOX_IDLE_POLL_MS = 15 * 60_000;
const STATE_KEY = 'resendInboxWatch';
const NOTIFICATION_PREFIX = 'resend-inbox:';
const SUMMARY_NOTIFICATION_ID = `${NOTIFICATION_PREFIX}summary`;
const REAUTH_NOTIFICATION_ID = `${NOTIFICATION_PREFIX}reauth`;
const RESEND_API_KEYS_URL = 'https://resend.com/api-keys';
const MAX_SINGLE_NOTIFICATIONS = 3;
// A device with no key asks this rarely; connecting from settings clears it at once.
const NOT_CONNECTED_BACKOFF_MS = 30 * 60_000;

/** Absent until the first poll after connecting, which only records what is already there. */
export type ResendInboxWatchState =
  | {
      status: 'watching';
      seen: string[];
      /** Newest receivedAt ever seen, so an old email re-entering the feed is not news. */
      newestAt: number;
      links: Record<string, string>;
    }
  | { status: 'not-connected'; until: number };

export interface ResendInboxPollDeps {
  api: Pick<ResendInboxApi, 'listResendEmails'>;
  notifier: Notifier;
  now: () => number;
  storage?: KeyValueStore;
}

async function readState(storage: KeyValueStore): Promise<ResendInboxWatchState | null> {
  return storage.get<ResendInboxWatchState>(STATE_KEY, 'local');
}

function notificationId(email: ResendNotice): string {
  return `${NOTIFICATION_PREFIX}${email.id}`;
}

async function announce(notifier: Notifier, fresh: ResendNotice[]): Promise<void> {
  if (fresh.length > MAX_SINGLE_NOTIFICATIONS) {
    await notifier.notify({
      id: SUMMARY_NOTIFICATION_ID,
      title: `${fresh.length} new emails in Resend`,
      body: [...new Set(fresh.map((email) => email.sender))].join(', '),
    });
    return;
  }
  for (const email of fresh) {
    await notifier.notify({ id: notificationId(email), title: email.sender, body: email.subject });
  }
}

const NO_SESSION = new Set(['invalid_token', 'unauthorized']);

/**
 * The feed, or null when there is no key or no Cuewise session to ask with; a key Resend dropped
 * is announced once, then null.
 */
async function readFeed(deps: ResendInboxPollDeps): Promise<ResendNotice[] | null> {
  try {
    return await deps.api.listResendEmails();
  } catch (error) {
    const code = problemCode(error) ?? '';
    if (NO_SESSION.has(code)) {
      return null;
    }
    if (code !== 'provider_reauth_required') {
      throw error;
    }
    await deps.notifier.notify({
      id: REAUTH_NOTIFICATION_ID,
      title: 'Resend stopped accepting your key',
      body: 'Paste a new one under Settings → Resend inbox.',
    });
    return null;
  }
}

/** One poll of the user's Resend inbox through the Cuewise API; notifies about new mail. */
export async function pollResendInbox(deps: ResendInboxPollDeps): Promise<void> {
  const storage = deps.storage ?? getStorage();
  const state = await readState(storage);
  const now = deps.now();
  if (state?.status === 'not-connected' && state.until > now) {
    return;
  }
  const emails = await readFeed(deps);
  if (emails === null) {
    const idle: ResendInboxWatchState = {
      status: 'not-connected',
      until: now + NOT_CONNECTED_BACKOFF_MS,
    };
    await storage.set(STATE_KEY, idle, 'local');
    return;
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
    links[notificationId(email)] = email.url;
  }
  const next: ResendInboxWatchState = {
    status: 'watching',
    seen: emails.map((email) => email.id),
    newestAt: Math.max(watching?.newestAt ?? 0, ...emails.map((email) => email.receivedAt)),
    links,
  };
  await storage.set(STATE_KEY, next, 'local');
  if (fresh.length > 0) {
    await announce(deps.notifier, fresh);
  }
}

export interface ResendInboxWatchDeps {
  scheduler: SchedulerHost;
  api: Pick<ResendInboxApi, 'listResendEmails'>;
  notifier: Notifier;
  /** The host's reading of whether someone is at the machine. */
  isActive: () => boolean | Promise<boolean>;
  now?: () => number;
}

export interface ResendInboxWatch {
  /** Someone is at the machine: the next poll comes within a minute, never later than planned. */
  userActive(): Promise<void>;
}

/** Polls on a one-shot wake that each fire re-arms: every minute while active, else every 15. */
export function startResendInboxWatch(deps: ResendInboxWatchDeps): ResendInboxWatch {
  const now = deps.now ?? Date.now;
  let dueAt: number | null = null;
  const arm = async (delay: number): Promise<void> => {
    dueAt = now() + delay;
    await deps.scheduler.scheduleAt(RESEND_INBOX_WAKE_ID, new Date(dueAt));
  };

  deps.scheduler.onFire(async (id) => {
    if (id !== RESEND_INBOX_WAKE_ID) {
      return;
    }
    dueAt = null;
    try {
      await pollResendInbox({ api: deps.api, notifier: deps.notifier, now });
    } catch (error) {
      logger.debug('Resend inbox poll failed; the next wake retries', { error });
    } finally {
      const active = await deps.isActive();
      await arm(active ? RESEND_INBOX_ACTIVE_POLL_MS : RESEND_INBOX_IDLE_POLL_MS);
    }
  });

  return {
    userActive: async () => {
      if (dueAt !== null && dueAt <= now() + RESEND_INBOX_ACTIVE_POLL_MS) {
        return;
      }
      await arm(RESEND_INBOX_ACTIVE_POLL_MS);
    },
  };
}

/** After a connect or disconnect: the next poll runs now-ish and starts from a fresh baseline. */
export async function resetResendInboxWatch(storage: KeyValueStore = getStorage()) {
  await storage.remove(STATE_KEY, 'local');
}

export function isResendInboxNotification(notificationId: string): boolean {
  return notificationId.startsWith(NOTIFICATION_PREFIX);
}

/** The Resend page a clicked notification opens: the email, the API keys, or the receiving list. */
export async function resendInboxNotificationUrl(
  notificationId: string,
  storage: KeyValueStore = getStorage()
): Promise<string> {
  if (notificationId === REAUTH_NOTIFICATION_ID) {
    return RESEND_API_KEYS_URL;
  }
  const state = await readState(storage);
  return (
    (state?.status === 'watching' ? state.links[notificationId] : undefined) ?? RESEND_RECEIVING_URL
  );
}
