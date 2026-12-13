import { playInboxSound, resumeAudio } from '@cuewise/app/toolbar-overview';
import { logger } from '@cuewise/shared';
import { isInboxChimeMessage } from '../inbox/inbox-chime';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!isInboxChimeMessage(msg)) {
    return false;
  }
  resumeAudio()
    .then(async (state) => {
      const played = await playInboxSound(msg.sound);
      sendResponse({ state, played });
    })
    .catch((error: unknown) => logger.warn('Could not play the inbox chime', { error }));
  return true;
});
