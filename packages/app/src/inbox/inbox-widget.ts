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
      /** Saved before the watcher kept emails or unread totals, so its next poll fills them in. */
      checking: boolean;
      /** Mail received up to this time was already there when the inbox was connected. */
      baselineAt?: number;
      address?: string;
      /** Null where only new mail can be counted. */
      unread: UnreadTotal | null;
    }
  | { source: WidgetSource; status: 'not-connected'; reauth: boolean };

export type WatchingInboxEntry = Extract<InboxWidgetEntry, { status: 'watching' }>;

export const INBOX_SEEN_KEY = 'inboxWidgetSeenAt';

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
          checking: state.recent === undefined || state.unread === undefined,
          baselineAt: state.baselineAt,
          address: state.address,
          unread: state.unread ?? null,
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

export interface MailCount extends UnreadTotal {
  kind: InboxCounts;
}

export interface CountedInbox extends MailCount {
  entry: WatchingInboxEntry;
  /** Ids of the listed emails that count. */
  marked: ReadonlySet<string>;
}

/** An inbox without an unread total counts its new mail, whichever count was chosen. */
function countInbox(entry: WatchingInboxEntry, seenAt: number, counts: InboxCounts): CountedInbox {
  if (counts === 'unread' && entry.unread !== null) {
    const marked = new Set(entry.emails.map(({ id }) => id));
    return { entry, kind: 'unread', ...entry.unread, marked };
  }
  const newAfter = Math.max(seenAt, entry.baselineAt ?? 0);
  const marked = new Set(
    entry.emails.filter(({ receivedAt }) => receivedAt > newAfter).map(({ id }) => id)
  );
  // Once new mail fills what the watcher keeps, older new mail may be missing.
  return { entry, kind: 'new', count: marked.size, more: marked.size >= INBOX_RECENT_KEPT, marked };
}

/** The watched inboxes, each with what it counts; the badge, popup and widget all show this. */
export function countInboxes(
  entries: InboxWidgetEntry[],
  seenAt: number,
  counts: InboxCounts
): CountedInbox[] {
  return entries.flatMap((entry) =>
    entry.status === 'watching' ? [countInbox(entry, seenAt, counts)] : []
  );
}

export function totalMail(inboxes: MailCount[]): MailCount {
  return {
    count: inboxes.reduce((sum, { count }) => sum + count, 0),
    more: inboxes.some(({ more }) => more),
    kind: inboxes.some(({ kind }) => kind === 'unread') ? 'unread' : 'new',
  };
}

export function mailCountLabel({ count, more, kind }: MailCount): string {
  return `${count}${more ? '+' : ''} ${kind}`;
}

/** What an inbox with no mail says; null while it has mail to list or count. */
export function emptyInboxNote(
  { entry, count }: CountedInbox,
  checkRunning: boolean
): string | null {
  if (entry.emails.length > 0 || count > 0) {
    return null;
  }
  if (!entry.checking) {
    return 'No new mail';
  }
  return checkRunning ? 'Checking for mail…' : 'Not checked yet';
}

/** Whether the provider holds mail past the first `shown` rows. */
export function hasMoreMail({ entry, count }: CountedInbox, shown: number): boolean {
  return Math.max(entry.emails.length, count) > Math.min(entry.emails.length, shown);
}

export function newestReceivedAt(entries: InboxWidgetEntry[]): number {
  return Math.max(
    0,
    ...entries.flatMap((entry) =>
      entry.status === 'watching' ? entry.emails.map((email) => email.receivedAt) : []
    )
  );
}
