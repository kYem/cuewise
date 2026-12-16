import { inboxStateKey, offerInboxWidget } from '@cuewise/app/toolbar-overview';
import {
  getStorage,
  type InboxNotice,
  type InboxProviderId,
  type UnreadTotal,
} from '@cuewise/shared';

export const NOW = Date.parse('2026-12-06T09:00:00.000Z');

export const GMAIL = {
  id: 'gmail',
  label: 'Gmail',
  listUrl: 'https://mail.google.com/mail/u/0/#inbox',
} as const;

export const RESEND = {
  id: 'resend',
  label: 'Resend',
  listUrl: 'https://resend.com/inboxes',
} as const;

export function email(
  id: string,
  minutesAgo: number,
  overrides: Partial<InboxNotice> = {}
): InboxNotice {
  return {
    id,
    sender: `Sender ${id} <${id}@example.com>`,
    subject: `Subject ${id}`,
    receivedAt: NOW - minutesAgo * 60_000,
    url: `https://mail.example/${id}`,
    to: 'info@example.com',
    ...overrides,
  };
}

/** What the watcher saves after a poll, newest first. */
export async function seedInbox(
  source: InboxProviderId,
  recent: InboxNotice[],
  address?: string,
  unread: UnreadTotal | null = null
): Promise<void> {
  await getStorage().set(
    inboxStateKey(source),
    {
      status: 'watching',
      links: {},
      newestAt: recent[0]?.receivedAt ?? 0,
      recent,
      address,
      unread,
    },
    'local'
  );
}

export async function seedUncheckedInbox(source: InboxProviderId): Promise<void> {
  await getStorage().set(
    inboxStateKey(source),
    { status: 'watching', links: {}, newestAt: 0 },
    'local'
  );
}

export function offerInboxes(...sources: (typeof GMAIL | typeof RESEND)[]): void {
  offerInboxWidget(sources);
}
