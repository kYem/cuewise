import type { Notifier } from '@cuewise/shared';
import type { InboxEmailNotice } from './resend-api';

export const INBOX_POLL_WAKE_ID = 'inbox-poll';
export const INBOX_POLL_MINUTES = 1;
export const INBOX_STATE_KEY = 'inboxWatch';

const NOTIFICATION_PREFIX = 'inbox:';
const SUMMARY_NOTIFICATION_ID = `${NOTIFICATION_PREFIX}summary`;
const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';
// Past this many at once, one summary beats a stack of toasts.
const MAX_SINGLE_NOTIFICATIONS = 3;
// At least the page size read, so an id dropped here has also left what Resend answers.
const MAX_REMEMBERED = 100;

export interface InboxWatchState {
  seen: string[];
  links: Record<string, string>;
}

export interface InboxWatcherDeps {
  listInboxEmails: () => Promise<InboxEmailNotice[]>;
  notifier: Notifier;
  readState: () => Promise<InboxWatchState | undefined>;
  writeState: (state: InboxWatchState) => Promise<void>;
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
 * One poll of the user's Resend inbox. The first poll after connecting only records what is
 * already there, so connecting never replays old mail as new.
 */
export async function pollInbox(deps: InboxWatcherDeps): Promise<void> {
  const state = await deps.readState();
  const emails = await deps.listInboxEmails();
  const seen = new Set(state?.seen ?? []);
  const fresh = state === undefined ? [] : emails.filter((email) => !seen.has(email.id)).reverse();
  const kept = emails.slice(0, MAX_REMEMBERED);
  const links: Record<string, string> = {};
  for (const email of kept) {
    links[notificationId(email)] = email.url;
  }
  await deps.writeState({ seen: kept.map((email) => email.id), links });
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
