import type { Notifier } from '@cuewise/shared';
import type { InboxEmailNotice } from '@cuewise/sync-client';
import { vi } from 'vitest';
import type { InboxWatcherDeps, InboxWatchState } from '../inbox-watcher';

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
export function watcher(feed: InboxEmailNotice[] | null, initial?: InboxWatchState) {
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
    now: () => NOW,
  };
  return { deps, notifier, listInboxEmails, state: () => state };
}
