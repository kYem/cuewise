import type { ResendInboxHost } from '@cuewise/app';
import { logger } from '@cuewise/shared';
import { listReceivedEmails, RESEND_API_ORIGIN, ResendKeyRejectedError } from './resend-api';
import { clearResendInbox, resendInboxStatus, saveResendInbox } from './resend-inbox-store';

const RESEND_ORIGINS = [`${RESEND_API_ORIGIN}/*`];

export function createChromeResendInboxHost(): ResendInboxHost {
  return {
    status: resendInboxStatus,
    async connect(apiKey) {
      // Asked before any network wait, which would outlast the click's user activation.
      let granted: boolean;
      try {
        granted = await chrome.permissions.request({ origins: RESEND_ORIGINS });
      } catch (error) {
        logger.error('Failed to request the Resend host permission', error);
        return 'permission_denied';
      }
      if (!granted) {
        return 'permission_denied';
      }
      try {
        await saveResendInbox(apiKey, await listReceivedEmails(apiKey));
        return 'connected';
      } catch (error) {
        if (error instanceof ResendKeyRejectedError) {
          return 'invalid_key';
        }
        logger.warn('Could not check the Resend API key', { error });
        return 'unreachable';
      }
    },
    disconnect: clearResendInbox,
  };
}
