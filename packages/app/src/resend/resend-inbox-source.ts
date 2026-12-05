import { RESEND_RECEIVING_URL } from '@cuewise/shared';
import { InboxReauthRequiredError, type InboxSource } from '../inbox/inbox-source';
import { problemCode } from '../utils/problem-code';
import type { ResendInboxApi } from './resend-inbox-host';

const RESEND_API_KEYS_URL = 'https://resend.com/api-keys';
const NO_SESSION = new Set(['invalid_token', 'unauthorized']);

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
        return await api.listResendEmails();
      } catch (error) {
        const code = problemCode(error) ?? '';
        if (NO_SESSION.has(code)) {
          return null;
        }
        if (code === 'provider_reauth_required') {
          throw new InboxReauthRequiredError('Resend dropped the stored key');
        }
        throw error;
      }
    },
  };
}
