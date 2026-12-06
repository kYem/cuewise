import { logger } from '@cuewise/shared';

const INBOX_CHIME_MESSAGE = 'inbox-chime';
const OFFSCREEN_URL = 'offscreen.html';

let opening: Promise<void> | null = null;

export function isInboxChimeMessage(msg: unknown): boolean {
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
export async function playInboxChime(): Promise<void> {
  if (!chrome.offscreen) {
    return;
  }
  await ensureOffscreen();
  const reply: { state?: string } | undefined = await chrome.runtime.sendMessage({
    type: INBOX_CHIME_MESSAGE,
  });
  if (reply?.state !== 'running') {
    logger.warn('The new-mail chime may not have been heard', { audio: reply?.state });
  }
}
