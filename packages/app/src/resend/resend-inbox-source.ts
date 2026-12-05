import { type InboxSource, RESEND_RECEIVING_URL } from '@cuewise/shared';
import { isNoSessionProblem, problemCode } from '../utils/problem-code';
import type { ResendInboxApi } from './resend-inbox-host';

const RESEND_API_KEYS_URL = 'https://resend.com/api-keys';

/** Resend read through the Cuewise API, which holds the sealed key. */
export function createResendInboxSource(
  api: Pick<ResendInboxApi, 'listResendEmails'>
): InboxSource {
  return {
    id: 'resend',
    label: 'Resend',
    listUrl: RESEND_RECEIVING_URL,
    reauthUrl: RESEND_API_KEYS_URL,
    reauthMessage: {
      title: 'Resend stopped accepting your key',
      body: 'Paste a new one under Settings → Inbox.',
    },
    async list() {
      try {
        const emails = await api.listResendEmails();
        return emails === null ? { kind: 'not-connected' } : { kind: 'emails', emails };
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
  };
}
