import {
  getStorage,
  type InboxAction,
  type InboxCounts,
  type InboxNotice,
  type InboxSource,
  type KeyValueStore,
  type UnreadTotal,
} from '@cuewise/shared';
import {
  actOnInboxEmail,
  INBOX_RECENT_KEPT,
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
      /** Absent where only new mail can be counted. */
      unread?: UnreadTotal;
    }
  | { source: WidgetSource; status: 'not-connected'; reauth: boolean };

export type WatchingInboxEntry = Extract<InboxWidgetEntry, { status: 'watching' }>;

export const INBOX_SEEN_KEY = 'inboxWidgetSeenAt';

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
          unread: state.unread,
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

export interface MailCount {
  count: number;
  more: boolean;
  kind: InboxCounts;
}

export function mailCountLabel({ count, more, kind }: MailCount): string {
  return `${count}${more ? '+' : ''} ${kind}`;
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

/** An inbox that can't report unread mail, or hasn't yet, counts new mail whatever was chosen. */
function countedKind(entry: WatchingInboxEntry, counts: InboxCounts): InboxCounts {
  return entry.unread === undefined ? 'new' : counts;
}

/** How a row is marked; null for mail that doesn't count. */
export function emailMark(
  entry: WatchingInboxEntry,
  email: InboxNotice,
  seenAt: number,
  counts: InboxCounts
): InboxCounts | null {
  if (countedKind(entry, counts) === 'unread') {
    return 'unread';
  }
  return email.receivedAt > Math.max(seenAt, entry.baselineAt ?? 0) ? 'new' : null;
}

/** `more` once new mail fills what the watcher keeps, so older new mail may be missing. */
function countInbox(entry: WatchingInboxEntry, seenAt: number, counts: InboxCounts): UnreadTotal {
  if (counts === 'unread' && entry.unread !== undefined) {
    return entry.unread;
  }
  const count = entry.emails.filter(
    (email) => emailMark(entry, email, seenAt, counts) !== null
  ).length;
  return { count, more: count >= INBOX_RECENT_KEPT };
}

export function countMail(
  entries: InboxWidgetEntry[],
  seenAt: number,
  counts: InboxCounts
): MailCount {
  const watching = entries.flatMap((entry) => (entry.status === 'watching' ? [entry] : []));
  const perInbox = watching.map((entry) => countInbox(entry, seenAt, counts));
  return {
    count: perInbox.reduce((sum, { count }) => sum + count, 0),
    more: perInbox.some(({ more }) => more),
    kind: watching.some((entry) => countedKind(entry, counts) === 'unread') ? 'unread' : 'new',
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
