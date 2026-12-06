import {
  getStorage,
  type InboxNotice,
  type InboxSource,
  type KeyValueStore,
} from '@cuewise/shared';
import { type InboxWatchState, inboxStateKey } from './inbox-watcher';

type WidgetSource = Pick<InboxSource, 'id' | 'label' | 'listUrl'>;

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
    }
  | { source: WidgetSource; status: 'not-connected'; reauth: boolean };

const SEEN_KEY = 'inboxWidgetSeenAt';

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
        };
      }
      return { source, status: 'not-connected', reauth: state?.reauth === true };
    })
  );
}

export async function readInboxSeenAt(storage: KeyValueStore = getStorage()): Promise<number> {
  return (await storage.get<number>(SEEN_KEY, 'local')) ?? 0;
}

export async function markInboxSeen(
  at: number,
  storage: KeyValueStore = getStorage()
): Promise<void> {
  await storage.set(SEEN_KEY, at, 'local');
}
