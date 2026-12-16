import {
  getStorage,
  type InboxNotice,
  type InboxProviderId,
  type InboxSource,
  type Notifier,
  type SchedulerHost,
  type UnreadTotal,
} from '@cuewise/shared';
import { vi } from 'vitest';
import {
  type InboxPollDeps,
  type InboxWatchDeps,
  type InboxWatchState,
  inboxStateKey,
  startInboxWatch,
} from '../inbox-watcher';
import type { WatchingInboxEntry } from '../inbox-widget';

export const NOW = Date.parse('2026-12-05T12:00:00.000Z');

export async function seedUncheckedInbox(source: InboxProviderId = 'resend'): Promise<void> {
  await getStorage().set(
    inboxStateKey(source),
    { status: 'watching', links: {}, newestAt: 0 },
    'local'
  );
}

export function watchingEntry(overrides: Partial<WatchingInboxEntry> = {}): WatchingInboxEntry {
  return {
    source: fakeSource([]),
    status: 'watching',
    emails: [],
    checking: false,
    unread: null,
    ...overrides,
  };
}

export function notice(id: string, overrides: Partial<InboxNotice> = {}): InboxNotice {
  return {
    id,
    sender: `${id}@example.com`,
    subject: `Subject ${id}`,
    receivedAt: NOW,
    url: `https://mail.example/${id}`,
    ...overrides,
  };
}

/** A source over a fixed feed (newest first); `null` means nothing is connected. */
export function fakeSource(
  feed: InboxNotice[] | null,
  id: InboxProviderId = 'resend',
  label = 'Resend',
  reauthUrl: string | null = `https://${id}.example/reconnect`
) {
  return {
    id,
    label,
    listUrl: `https://${id}.example/inbox`,
    reauthUrl,
    reauthMessage: { title: `${label} needs you`, body: 'Connect again.' },
    list: vi.fn<InboxSource['list']>(async () =>
      feed === null ? { kind: 'not-connected' } : { kind: 'emails', emails: feed, unread: null }
    ),
    act: vi.fn<NonNullable<InboxSource['act']>>(async () => {}),
  };
}

function fakeNotifier() {
  return {
    notify: vi.fn<Notifier['notify']>(async () => {}),
    clear: vi.fn<Notifier['clear']>(async () => {}),
    permission: vi.fn<Notifier['permission']>(async () => 'granted'),
  };
}

export function poller(sources: InboxSource[], now = NOW) {
  const notifier = fakeNotifier();
  const deps: InboxPollDeps = { sources, notifier, now: () => now };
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

/** A watch over one empty source, with a clock the test moves and a presence it sets. */
export function watchHarness(
  overrides: Partial<Pick<InboxWatchDeps, 'isActive' | 'holdUntil'>> = {}
) {
  const clock = { now: NOW };
  const { scheduler, fire } = fakeScheduler();
  const source = fakeSource([]);
  const notifier = fakeNotifier();
  const watch = startInboxWatch({
    scheduler,
    sources: [source],
    notifier,
    isActive: () => true,
    now: () => clock.now,
    ...overrides,
  });
  const lastWake = () => scheduler.scheduleAt.mock.calls.at(-1)?.[1].getTime();
  return { watch, scheduler, fire, source, notifier, clock, lastWake };
}

/** The ids the watch last recorded for a source; empty before its first poll. */
export async function inboxRecentIds(source: InboxProviderId): Promise<string[]> {
  const state = await getStorage().get<InboxWatchState>(inboxStateKey(source), 'local');
  return state?.status === 'watching' ? (state.recent ?? []).map((email) => email.id) : [];
}

export async function inboxUnread(
  source: InboxProviderId
): Promise<UnreadTotal | null | undefined> {
  const state = await getStorage().get<InboxWatchState>(inboxStateKey(source), 'local');
  return state?.status === 'watching' ? state.unread : undefined;
}
