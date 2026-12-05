import type { Notifier, ResendNotice, SchedulerHost } from '@cuewise/shared';
import { vi } from 'vitest';
import {
  type ResendInboxPollDeps,
  type ResendInboxWatchDeps,
  startResendInboxWatch,
} from '../resend-inbox-watcher';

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

function fakeNotifier() {
  return {
    notify: vi.fn<Notifier['notify']>(async () => {}),
    clear: vi.fn<Notifier['clear']>(async () => {}),
    permission: vi.fn<Notifier['permission']>(async () => 'granted'),
  };
}

/** A poller over a fixed feed (newest first, as the server answers); `null` means no key. */
export function poller(feed: ResendNotice[] | null, now = NOW) {
  const notifier = fakeNotifier();
  const api = { listResendEmails: vi.fn(async () => feed) };
  const deps: ResendInboxPollDeps = { api, notifier, now: () => now };
  return { deps, notifier, api };
}

/** Rejects listResendEmails with a problem code, the way the API client does. */
export function rejectingPoller(code: string, now = NOW) {
  const { deps, notifier } = poller(null, now);
  deps.api.listResendEmails = vi.fn(async () => {
    throw Object.assign(new Error(code), { code });
  });
  return { deps, notifier };
}

/** A scheduler whose wakes fire only when the test calls `fire()`. */
export function fakeScheduler() {
  const handlers: ((id: string) => void | Promise<void>)[] = [];
  const scheduler = {
    deliversInBackground: true,
    persistsAcrossRestarts: true,
    scheduleAt: vi.fn<SchedulerHost['scheduleAt']>(async () => {}),
    cancel: vi.fn<SchedulerHost['cancel']>(async () => {}),
    onFire: (handler: (id: string) => void | Promise<void>) => {
      handlers.push(handler);
      return () => {};
    },
  };
  const fire = async (id: string) => {
    for (const handler of handlers) {
      await handler(id);
    }
  };
  return { scheduler, fire };
}

/** A watch over a fixed feed, with a clock the test moves and a presence it sets. */
export function watchHarness(overrides: Partial<Pick<ResendInboxWatchDeps, 'isActive'>> = {}) {
  const clock = { now: NOW };
  const { scheduler, fire } = fakeScheduler();
  const api = { listResendEmails: vi.fn(async (): Promise<ResendNotice[] | null> => []) };
  const watch = startResendInboxWatch({
    scheduler,
    api,
    notifier: fakeNotifier(),
    isActive: () => true,
    now: () => clock.now,
    ...overrides,
  });
  const lastWake = () => scheduler.scheduleAt.mock.calls.at(-1)?.[1].getTime();
  return { watch, scheduler, fire, api, clock, lastWake };
}
