import {
  countNewMail,
  INBOX_SEEN_KEY,
  inboxStateKey,
  markInboxSeen,
  newestReceivedAt,
  offerInboxWidget,
  readInboxWidget,
  type WidgetSource,
} from '@cuewise/app/toolbar-overview';
import { getStorage, logger } from '@cuewise/shared';

const BADGE_COLOR = '#7c3aed';
const BADGE_MAX = 99;

export function badgeText({ count, more }: { count: number; more: boolean }): string {
  if (count === 0) {
    return '';
  }
  if (count > BADGE_MAX) {
    return `${BADGE_MAX}+`;
  }
  return more ? `${count}+` : String(count);
}

/** New mail only: reminders already reach the user as notifications. */
export async function updateInboxBadge(): Promise<void> {
  const [entries, stored] = await Promise.all([
    readInboxWidget(),
    getStorage().getMany([INBOX_SEEN_KEY], 'local'),
  ]);
  const saved = stored?.[INBOX_SEEN_KEY];
  if (stored === null || saved?.readable === false) {
    throw new Error('Could not read when the mail was last seen');
  }
  // Nothing marked seen yet: what the watcher already holds was there before Cuewise looked.
  const seenAt =
    saved === undefined ? Math.max(Date.now(), newestReceivedAt(entries)) : Number(saved.value);
  if (saved === undefined) {
    await markInboxSeen(seenAt);
  }
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  await chrome.action.setBadgeText({ text: badgeText(countNewMail(entries, seenAt)) });
}

// One at a time, so an older count can't land after a newer one.
let refreshing: Promise<void> = Promise.resolve();

function refreshBadge(): Promise<void> {
  refreshing = refreshing.then(updateInboxBadge).catch((error: unknown) => {
    logger.warn('Could not update the new-mail badge', { error });
  });
  return refreshing;
}

/** Keeps the badge in step with each poll and with mail seen in the popup or the widget. */
export function watchInboxBadge(sources: readonly WidgetSource[]): Promise<void> {
  offerInboxWidget(sources);
  const keys = new Set([INBOX_SEEN_KEY, ...sources.map((source) => inboxStateKey(source.id))]);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((key) => keys.has(key))) {
      refreshBadge();
    }
  });
  return refreshBadge();
}
