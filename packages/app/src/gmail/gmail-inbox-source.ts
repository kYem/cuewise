import type { InboxSource } from '@cuewise/shared';
import type { GmailInboxHost } from './gmail-inbox-host';

export const GMAIL_INBOX_URL = 'https://mail.google.com/mail/';

export function gmailAccountUrl(address: string): string {
  return `${GMAIL_INBOX_URL}?authuser=${encodeURIComponent(address)}#inbox`;
}

/** Gmail read from this device; the token never reaches Cuewise's servers. */
export function createGmailInboxSource(host: Pick<GmailInboxHost, 'listUnread'>): InboxSource {
  return {
    id: 'gmail',
    label: 'Gmail',
    listUrl: GMAIL_INBOX_URL,
    reauthUrl: null,
    reauthMessage: {
      title: 'Gmail needs you to sign in again',
      body: 'New mail checks are paused. Reconnect under Settings → Inbox.',
    },
    list: () => host.listUnread(),
  };
}
