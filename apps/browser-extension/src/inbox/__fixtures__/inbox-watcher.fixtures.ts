import type { Notifier } from '@cuewise/shared';
import { vi } from 'vitest';
import type { InboxWatcherDeps, InboxWatchState } from '../inbox-watcher';
import type { InboxEmailNotice } from '../resend-api';

export const NOW = Date.parse('2026-12-05T12:00:00.000Z');

export function notice(id: string, overrides: Partial<InboxEmailNotice> = {}): InboxEmailNotice {
  return {
    id,
    sender: `${id}@example.com`,
    subject: `Subject ${id}`,
    receivedAt: NOW,
    url: `https://resend.com/emails/receiving/${id}`,
    ...overrides,
  };
}

/** Newest first, as the server answers. */
export function watcher(feed: InboxEmailNotice[], initial?: InboxWatchState) {
  let state = initial;
  const notifier = {
    notify: vi.fn<Notifier['notify']>(async () => {}),
    clear: vi.fn<Notifier['clear']>(async () => {}),
    permission: vi.fn<Notifier['permission']>(async () => 'granted'),
  };
  const listInboxEmails = vi.fn(async () => feed);
  const deps: InboxWatcherDeps = {
    listInboxEmails,
    notifier,
    readState: async () => state,
    writeState: async (next) => {
      state = next;
    },
  };
  return { deps, notifier, listInboxEmails, state: () => state };
}

/** One received email as Resend's list endpoint answers it. */
export function resendEmail(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    to: ['support@cuewise.app'],
    from: `${id}@example.com`,
    created_at: '2026-12-05T12:00:00.000Z',
    subject: `Subject ${id}`,
    attachments: [],
    ...overrides,
  };
}

export function resendFetch(status: number, body: unknown) {
  return vi.fn<typeof fetch>(
    async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  );
}
