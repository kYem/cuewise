import type { InboxSound } from '@cuewise/app/toolbar-overview';
import { logger } from '@cuewise/shared';

const INBOX_CHIME_MESSAGE = 'inbox-chime';
const OFFSCREEN_URL = 'offscreen.html';

let opening: Promise<void> | null = null;

interface InboxChimeMessage {
  type: typeof INBOX_CHIME_MESSAGE;
  sound: InboxSound;
}

export function isInboxChimeMessage(msg: unknown): msg is InboxChimeMessage {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as { type?: unknown }).type === INBOX_CHIME_MESSAGE
  );
}

async function ensureOffscreen(): Promise<void> {
  const open = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (open.length > 0) {
    return;
  }
  // Two chimes close together would otherwise both try to create the one allowed document.
  opening ??= chrome.offscreen
    .createDocument({
      url: OFFSCREEN_URL,
      reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
      justification: 'Plays the new-mail chime',
    })
    .finally(() => {
      opening = null;
    });
  await opening;
}

/** The service worker has no audio, so the chime plays in an offscreen document. */
export async function playInboxChime(sound: InboxSound): Promise<void> {
  if (!chrome.offscreen) {
    return;
  }
  await ensureOffscreen();
  const message: InboxChimeMessage = { type: INBOX_CHIME_MESSAGE, sound };
  const reply: { state?: string; played?: boolean } | undefined =
    await chrome.runtime.sendMessage(message);
  if (reply?.state !== 'running' || reply.played !== true) {
    logger.warn('The new-mail chime may not have been heard', {
      audio: reply?.state,
      played: reply?.played,
    });
  }
}
