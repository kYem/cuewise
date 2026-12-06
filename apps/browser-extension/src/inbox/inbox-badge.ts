import {
  countNewMail,
  INBOX_SEEN_KEY,
  inboxStateKey,
  readInboxSeenAt,
  readInboxWidget,
} from '@cuewise/app/toolbar-overview';
import { type InboxProviderId, logger } from '@cuewise/shared';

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
  const [entries, seenAt] = await Promise.all([readInboxWidget(), readInboxSeenAt()]);
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  await chrome.action.setBadgeText({ text: badgeText(countNewMail(entries, seenAt)) });
}

function refreshBadge(): Promise<void> {
  return updateInboxBadge().catch((error: unknown) => {
    logger.warn('Could not update the new-mail badge', { error });
  });
}

/** Keeps the badge in step with each poll and with mail seen in the popup or the widget. */
export function watchInboxBadge(sources: readonly InboxProviderId[]): Promise<void> {
  const keys = new Set([INBOX_SEEN_KEY, ...sources.map(inboxStateKey)]);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((key) => keys.has(key))) {
      refreshBadge();
    }
  });
  return refreshBadge();
}
