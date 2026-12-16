import { type InboxSource, RESEND_RECEIVING_URL } from '@cuewise/shared';
import { isNoSessionProblem, problemCode } from '../utils/problem-code';
import type { ResendInboxApi } from './resend-inbox-host';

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
        const feed = await api.listResendEmails();
        return feed === null
          ? { kind: 'not-connected' }
          : { kind: 'emails', emails: feed.emails, unread: feed.unread ?? null };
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
