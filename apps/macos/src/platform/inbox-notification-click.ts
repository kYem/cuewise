import { inboxNotificationUrl, isInboxNotification } from '@cuewise/app';
import { type InboxSource, logger } from '@cuewise/shared';
import { invoke } from '@tauri-apps/api/core';
import { openExternal } from './external-links';

async function openedInBrowser(id: string, sources: readonly InboxSource[]): Promise<boolean> {
  if (!isInboxNotification(id)) {
    return false;
  }
  try {
    const url = await inboxNotificationUrl(id, sources);
    if (url === null) {
      return false;
    }
    if (!(await openExternal(url))) {
      logger.warn('Refused to open a non-web link from an inbox notification', { id });
      return false;
    }
    return true;
  } catch (error) {
    logger.warn('Could not open the page an inbox notification points at', { id, error });
    return false;
  }
}

/** Opens the email a clicked inbox notification points at; any other click brings Cuewise forward. */
export async function openClickedNotification(
  id: string | null,
  sources: readonly InboxSource[]
): Promise<void> {
  if (id !== null && (await openedInBrowser(id, sources))) {
    return;
  }
  await invoke('reveal_main_window');
}
