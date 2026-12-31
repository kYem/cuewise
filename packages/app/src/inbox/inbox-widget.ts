import {
  getStorage,
  type InboxAction,
  type InboxCounts,
  type InboxNotice,
  type InboxSource,
  type KeyValueStore,
} from '@cuewise/shared';
import { gmailAccountUrl } from '../gmail/gmail-inbox-source';
import {
  actOnInboxEmail,
  INBOX_COUNT_MAX,
  type InboxWatchState,
  inboxStateKey,
} from './inbox-watcher';

export type WidgetSource = Pick<InboxSource, 'id' | 'label' | 'listUrl' | 'act'>;

let offered: readonly WidgetSource[] = [];
let checkNow: () => Promise<void> = async () => {};

/**
 * Called by each host at startup with the inboxes its watcher polls; none hides the widget.
 * `check` asks that watcher to poll now.
 */
export function offerInboxWidget(
  sources: readonly WidgetSource[],
  check: () => Promise<void> = async () => {}
): void {
  offered = sources;
  checkNow = check;
}

export function requestInboxCheck(): Promise<void> {
  return checkNow();
}

export function inboxWidgetSources(): readonly WidgetSource[] {
  return offered;
}

export type InboxWidgetEntry =
  | {
      source: WidgetSource;
      status: 'watching';
      emails: InboxNotice[];
      /** Saved before the watcher kept emails, so its next poll fills them in. */
      checking: boolean;
      /** Mail received up to this time was already there when the inbox was connected. */
      baselineAt?: number;
      address?: string;
    }
  | { source: WidgetSource; status: 'not-connected'; reauth: boolean };

export type WatchingInboxEntry = Extract<InboxWidgetEntry, { status: 'watching' }>;

export const INBOX_SEEN_KEY = 'inboxWidgetSeenAt';

/** Names the connected Gmail account, since a plain Gmail link opens the browser's default one. */
export function inboxListUrl({ source, address }: WatchingInboxEntry): string {
  return source.id === 'gmail' && address !== undefined ? gmailAccountUrl(address) : source.listUrl;
}

/** What an inbox with no mail says; null while it has mail to list. */
export function emptyInboxNote(entry: WatchingInboxEntry, checkRunning: boolean): string | null {
  if (entry.emails.length > 0) {
    return null;
  }
  if (!entry.checking) {
    return 'No new mail';
  }
  return checkRunning ? 'Checking for mail…' : 'Not checked yet';
}

/** What the watcher last saw in each offered inbox; the widget itself never asks a provider. */
export async function readInboxWidget(
  storage: KeyValueStore = getStorage()
): Promise<InboxWidgetEntry[]> {
  return Promise.all(
    offered.map(async (source): Promise<InboxWidgetEntry> => {
      const state = await storage.get<InboxWatchState>(inboxStateKey(source.id), 'local');
      if (state?.status === 'watching') {
        return {
          source,
          status: 'watching',
          emails: state.recent ?? [],
          checking: state.recent === undefined,
          baselineAt: state.baselineAt,
          address: state.address,
        };
      }
      return { source, status: 'not-connected', reauth: state?.reauth === true };
    })
  );
}

export async function readInboxSeenAt(storage: KeyValueStore = getStorage()): Promise<number> {
  return (await readInboxSeen(storage)) ?? 0;
}

/** `null` when no look was recorded; throws when storage can't be read. */
export async function readInboxSeen(storage: KeyValueStore = getStorage()): Promise<number | null> {
  const stored = await storage.getMany([INBOX_SEEN_KEY], 'local');
  if (stored === null) {
    throw new Error('Could not read when the mail was last seen');
  }
  const saved = stored[INBOX_SEEN_KEY];
  // A corrupt value reads as unset, so the next look overwrites it.
  return saved?.readable && typeof saved.value === 'number' ? saved.value : null;
}

export async function markInboxSeen(
  at: number,
  storage: KeyValueStore = getStorage()
): Promise<void> {
  // Storing 0 would count as a look and skip the badge's first-look seeding.
  if (at <= 0) {
    return;
  }
  const result = await storage.set(INBOX_SEEN_KEY, at, 'local');
  if (!result.success) {
    throw new Error('Could not save when the mail was last seen');
  }
}

export function newMailLabel(
  { count, more }: { count: number; more: boolean },
  counts: InboxCounts
): string {
  return `${count}${more ? '+' : ''} ${counts}`;
}

/** The row's action handler; undefined where the inbox or the email can't be changed. */
export function inboxEmailAction(
  entry: WatchingInboxEntry,
  email: InboxNotice
): ((action: InboxAction) => Promise<void>) | undefined {
  if (entry.source.act === undefined || email.threadId === undefined) {
    return undefined;
  }
  return (action) => actOnInboxEmail(entry.source, email.id, action);
}

/** The watcher keeps only unread mail, so counting unread counts every email it kept. */
export function isUnseenEmail(
  entry: WatchingInboxEntry,
  email: InboxNotice,
  seenAt: number,
  counts: InboxCounts
): boolean {
  return counts === 'unread' || email.receivedAt > Math.max(seenAt, entry.baselineAt ?? 0);
}

/** Each inbox counts up to INBOX_COUNT_MAX; `more` when one holds mail past that. */
export function countNewMail(
  entries: InboxWidgetEntry[],
  seenAt: number,
  counts: InboxCounts
): { count: number; more: boolean } {
  const perInbox = entries.flatMap((entry) =>
    entry.status === 'watching'
      ? [entry.emails.filter((email) => isUnseenEmail(entry, email, seenAt, counts)).length]
      : []
  );
  return {
    count: perInbox.reduce((sum, count) => sum + Math.min(count, INBOX_COUNT_MAX), 0),
    more: perInbox.some((count) => count > INBOX_COUNT_MAX),
  };
}

export function newestReceivedAt(entries: InboxWidgetEntry[]): number {
  return Math.max(
    0,
    ...entries.flatMap((entry) =>
      entry.status === 'watching' ? entry.emails.map((email) => email.receivedAt) : []
    )
  );
}
