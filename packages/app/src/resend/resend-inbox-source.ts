import {
  type InboxSource,
  RESEND_FEED_SIZE,
  RESEND_RECEIVING_URL,
  RESEND_THREADS_PER_INBOX,
  type ResendNotice,
  type UnreadTotal,
} from '@cuewise/shared';
import { isNoSessionProblem, problemCode } from '../utils/problem-code';
import type { ResendInboxApi } from './resend-inbox-host';

/** Only inbox threads carry a read state; the plain received list holds read mail too. */
function unreadTotal(emails: ResendNotice[]): UnreadTotal | undefined {
  if (emails.some((email) => email.threadId === undefined)) {
    return undefined;
  }
  const perInbox = new Map<string | undefined, number>();
  for (const { to } of emails) {
    perInbox.set(to, (perInbox.get(to) ?? 0) + 1);
  }
  return {
    count: emails.length,
    more:
      emails.length >= RESEND_FEED_SIZE ||
      [...perInbox.values()].some((count) => count >= RESEND_THREADS_PER_INBOX),
  };
}

export function createResendInboxSource(
  api: Pick<ResendInboxApi, 'listResendEmails' | 'actOnResendThread'>
): InboxSource {
  return {
    id: 'resend',
    label: 'Resend',
    listUrl: RESEND_RECEIVING_URL,
    reauthUrl: null,
    reauthMessage: {
      title: 'Resend needs you to connect again',
      body: 'New mail checks are paused. Reconnect under Settings → Inbox.',
    },
    async list() {
      try {
        const emails = await api.listResendEmails();
        return emails === null
          ? { kind: 'not-connected' }
          : { kind: 'emails', emails, unread: unreadTotal(emails) };
      } catch (error) {
        if (isNoSessionProblem(error)) {
          return { kind: 'not-connected' };
        }
        if (problemCode(error) === 'provider_reauth_required') {
          return { kind: 'reauth' };
        }
        throw error;
      }
    },
    async act(email, action) {
      if (email.threadId === undefined || email.to === undefined) {
        throw new Error('Only mail in a Resend inbox thread can be changed');
      }
      await api.actOnResendThread({ inbox: email.to, threadId: email.threadId, action });
    },
  };
}
