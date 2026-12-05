import {
  getStorage,
  type KeyValueStore,
  type Notifier,
  type ResendNotice,
  type Scheduler,
  type SchedulerHost,
} from '@cuewise/shared';
import type { ResendInboxApi } from './resend-inbox-host';

export const RESEND_INBOX_WAKE_ID = 'resend-inbox-poll';
export const RESEND_INBOX_ACTIVE_POLL_MS = 60_000;
// Mail can wait while nobody is at the machine; a return to the keyboard re-arms the short wake.
export const RESEND_INBOX_IDLE_POLL_MS = 15 * 60_000;
const STATE_KEY = 'resendInboxWatch';
const NOTIFICATION_PREFIX = 'resend-inbox:';
const SUMMARY_NOTIFICATION_ID = `${NOTIFICATION_PREFIX}summary`;
export const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';
// Past this many at once, one summary beats a stack of toasts.
const MAX_SINGLE_NOTIFICATIONS = 3;
// At least the feed size the server answers, so an id dropped here has left the feed too.
const MAX_REMEMBERED = 100;
// A device with no key asks this rarely; connecting from settings clears it at once.
const NOT_CONNECTED_BACKOFF_MS = 30 * 60_000;

export interface ResendInboxWatchState {
  /** Null until the first poll after connecting, which only records what is already there. */
  seen: string[] | null;
  links: Record<string, string>;
  idleUntil?: number;
}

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

/** One poll of the user's Resend inbox through the Cuewise API; notifies about new mail. */
export async function pollResendInbox(deps: ResendInboxPollDeps): Promise<void> {
  const storage = deps.storage ?? getStorage();
  const state = await readState(storage);
  const now = deps.now();
  if (state?.idleUntil !== undefined && state.idleUntil > now) {
    return;
  }
  const emails = await deps.api.listResendEmails();
  if (emails === null) {
    const idle: ResendInboxWatchState = {
      seen: null,
      links: {},
      idleUntil: now + NOT_CONNECTED_BACKOFF_MS,
    };
    await storage.set(STATE_KEY, idle, 'local');
    return;
  }
  const seen = state?.seen ?? null;
  const known = new Set(seen ?? []);
  const fresh = seen === null ? [] : emails.filter((email) => !known.has(email.id)).reverse();
  const kept = emails.slice(0, MAX_REMEMBERED);
  const links: Record<string, string> = {};
  for (const email of kept) {
    links[notificationId(email)] = email.url;
  }
  const next: ResendInboxWatchState = { seen: kept.map((email) => email.id), links };
  await storage.set(STATE_KEY, next, 'local');
  if (fresh.length > 0) {
    await announce(deps.notifier, fresh);
  }
}

/**
 * One-shot, so each fire re-arms it; the host calls this at start, after every poll, and when the
 * user comes back. `active` is the host's own reading of whether someone is at the machine.
 */
export async function armResendInboxPoll(
  scheduler: Scheduler,
  active: boolean,
  now: () => number = Date.now
) {
  const delay = active ? RESEND_INBOX_ACTIVE_POLL_MS : RESEND_INBOX_IDLE_POLL_MS;
  await scheduler.scheduleAt(RESEND_INBOX_WAKE_ID, new Date(now() + delay));
}

export interface ResendInboxWatch {
  api: Pick<ResendInboxApi, 'listResendEmails'>;
  scheduler: SchedulerHost;
  notifier: Notifier;
  /** The host's own reading of whether someone is at the machine; idle polls rarely. */
  isActive: () => boolean | Promise<boolean>;
}

/** Polls on each wake and re-arms; returns the re-arm, for the host to call at start and on return. */
export function watchResendInbox(watch: ResendInboxWatch): () => Promise<void> {
  const rearm = async () => armResendInboxPoll(watch.scheduler, await watch.isActive());
  watch.scheduler.onFire(async (id) => {
    if (id !== RESEND_INBOX_WAKE_ID) {
      return;
    }
    try {
      await pollResendInbox({ api: watch.api, notifier: watch.notifier, now: Date.now });
    } finally {
      await rearm();
    }
  });
  return rearm;
}

/** After a connect or disconnect: the next poll runs now-ish and starts from a fresh baseline. */
export async function resetResendInboxWatch(storage: KeyValueStore = getStorage()) {
  await storage.remove(STATE_KEY, 'local');
}

export function isResendInboxNotification(notificationId: string): boolean {
  return notificationId.startsWith(NOTIFICATION_PREFIX);
}

/** The Resend page a clicked notification opens; the receiving list for a summary. */
export async function resendInboxNotificationUrl(
  notificationId: string,
  storage: KeyValueStore = getStorage()
): Promise<string> {
  const state = await readState(storage);
  return state?.links[notificationId] ?? RESEND_RECEIVING_URL;
}
