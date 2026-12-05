import type { Notifier, ResendNotice, Scheduler } from '@cuewise/shared';
import { vi } from 'vitest';
import type { ResendInboxPollDeps } from '../resend-inbox-watcher';

export const NOW = Date.parse('2026-12-05T12:00:00.000Z');

export function notice(id: string, overrides: Partial<ResendNotice> = {}): ResendNotice {
  return {
    id,
    sender: `${id}@example.com`,
    subject: `Subject ${id}`,
    receivedAt: NOW,
    url: `https://resend.com/emails/receiving/${id}`,
    ...overrides,
  };
}

/** A poller over a fixed feed (newest first, as the server answers); `null` means no key. */
export function poller(feed: ResendNotice[] | null, now = NOW) {
  const notifier = {
    notify: vi.fn<Notifier['notify']>(async () => {}),
    clear: vi.fn<Notifier['clear']>(async () => {}),
    permission: vi.fn<Notifier['permission']>(async () => 'granted'),
  };
  const api = { listResendEmails: vi.fn(async () => feed) };
  const deps: ResendInboxPollDeps = { api, notifier, now: () => now };
  return { deps, notifier, api };
}

export function fakeScheduler() {
  return {
    deliversInBackground: true,
    persistsAcrossRestarts: true,
    scheduleAt: vi.fn<Scheduler['scheduleAt']>(async () => {}),
    cancel: vi.fn<Scheduler['cancel']>(async () => {}),
  };
}
