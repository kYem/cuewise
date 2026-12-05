import type { Notifier } from '@cuewise/shared';
import type { InboxEmailNotice } from '@cuewise/sync-client';

export const INBOX_POLL_WAKE_ID = 'inbox-poll';
export const INBOX_POLL_MINUTES = 1;
export const INBOX_STATE_KEY = 'inboxWatch';

const NOTIFICATION_PREFIX = 'inbox:';
const SUMMARY_NOTIFICATION_ID = `${NOTIFICATION_PREFIX}summary`;
const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';
// Past this many at once, one summary beats a stack of toasts.
const MAX_SINGLE_NOTIFICATIONS = 3;
// Bounded by the server's feed size, so an id dropped here has also left the feed.
const MAX_REMEMBERED = 100;
// Every signed-in device asks once; only the operator's account is served the feed.
const NOT_SERVED_BACKOFF_MS = 24 * 60 * 60 * 1000;

export interface InboxWatchState {
  seen: string[];
  links: Record<string, string>;
  idleUntil?: number;
}

export interface InboxWatcherDeps {
  listInboxEmails: () => Promise<InboxEmailNotice[] | null>;
  notifier: Notifier;
  readState: () => Promise<InboxWatchState | undefined>;
  writeState: (state: InboxWatchState) => Promise<void>;
  now: () => number;
}

function notificationId(email: InboxEmailNotice): string {
  return `${NOTIFICATION_PREFIX}${email.id}`;
}

async function announce(notifier: Notifier, fresh: InboxEmailNotice[]): Promise<void> {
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

/**
 * One poll of the Resend inbox feed. The first successful poll only records what is already
 * there, so turning the watcher on never replays two weeks of mail.
 */
export async function pollInbox(deps: InboxWatcherDeps): Promise<void> {
  const state = await deps.readState();
  const now = deps.now();
  if (state?.idleUntil !== undefined && state.idleUntil > now) {
    return;
  }
  const emails = await deps.listInboxEmails();
  if (emails === null) {
    await deps.writeState({ seen: [], links: {}, idleUntil: now + NOT_SERVED_BACKOFF_MS });
    return;
  }
  const baseline = state === undefined || state.idleUntil !== undefined;
  const seen = new Set(state?.seen ?? []);
  const fresh = baseline ? [] : emails.filter((email) => !seen.has(email.id)).reverse();
  const links: Record<string, string> = {};
  for (const email of emails.slice(0, MAX_REMEMBERED)) {
    links[notificationId(email)] = email.url;
  }
  await deps.writeState({ seen: emails.slice(0, MAX_REMEMBERED).map((e) => e.id), links });
  if (fresh.length > 0) {
    await announce(deps.notifier, fresh);
  }
}

export function isInboxNotification(notificationId: string): boolean {
  return notificationId.startsWith(NOTIFICATION_PREFIX);
}

/** The Resend page an inbox notification opens; the receiving list when its link was dropped. */
export function inboxNotificationUrl(
  notificationId: string,
  state: InboxWatchState | undefined
): string {
  return state?.links[notificationId] ?? RESEND_RECEIVING_URL;
}
