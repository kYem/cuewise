import {
  countInboxes,
  INBOX_SEEN_KEY,
  inboxStateKey,
  markInboxSeen,
  newestReceivedAt,
  offerInboxWidget,
  readInboxSeen,
  readInboxWidget,
  totalMail,
  type WidgetSource,
} from '@cuewise/app/toolbar-overview';
import { logger } from '@cuewise/shared';
import { getSettings, settingsStorageKey } from '@cuewise/storage';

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

/** Mail only: reminders already reach the user as notifications. */
export async function updateInboxBadge(): Promise<void> {
  const { inboxCounts } = await getSettings();
  const [entries, saved] = await Promise.all([readInboxWidget(), readInboxSeen()]);
  let seenAt = saved;
  if (seenAt === null) {
    // Nothing marked seen yet: what the watcher already holds was there before Cuewise looked.
    seenAt = Math.max(Date.now(), newestReceivedAt(entries));
    await markInboxSeen(seenAt);
  }
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  const total = totalMail(countInboxes(entries, seenAt, inboxCounts));
  await chrome.action.setBadgeText({ text: badgeText(total) });
}

// One at a time, so an older count can't land after a newer one.
let refreshing: Promise<void> = Promise.resolve();

function refreshBadge(): void {
  refreshing = refreshing.then(updateInboxBadge).catch((error: unknown) => {
    logger.warn('Could not update the new-mail badge', { error });
  });
}

/** Keeps the badge in step with each poll, the count setting, and mail seen in the popup or widget. */
export function watchInboxBadge(sources: readonly WidgetSource[]): Promise<void> {
  offerInboxWidget(sources);
  const keys = new Set([
    INBOX_SEEN_KEY,
    settingsStorageKey('inboxCounts'),
    ...sources.map((source) => inboxStateKey(source.id)),
  ]);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((key) => keys.has(key))) {
      refreshBadge();
    }
  });
  refreshBadge();
  return refreshing;
}
