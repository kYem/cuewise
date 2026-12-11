import { inboxNotificationUrl, isInboxNotification } from '@cuewise/app';
import { type InboxSource, logger } from '@cuewise/shared';
import { invoke } from '@tauri-apps/api/core';
import { openExternal } from './external-links';

/** Opens what a clicked inbox notification points at, or brings Cuewise forward. */
export async function openInboxNotification(
  id: string,
  sources: readonly InboxSource[]
): Promise<void> {
  if (!isInboxNotification(id)) {
    return;
  }
  const url = await inboxNotificationUrl(id, sources);
  if (url !== null && (await openExternal(url))) {
    return;
  }
  if (url !== null) {
    logger.warn('Refused to open a non-web link from an inbox notification', { id });
  }
  await invoke('reveal_main_window');
}
