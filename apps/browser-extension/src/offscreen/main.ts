import { playStartSound, resumeAudio } from '@cuewise/app/toolbar-overview';
import { logger } from '@cuewise/shared';
import { isInboxChimeMessage } from '../inbox/inbox-chime';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!isInboxChimeMessage(msg)) {
    return false;
  }
  resumeAudio()
    .then((state) => {
      playStartSound(msg.sound);
      sendResponse({ state });
    })
    .catch((error: unknown) => logger.warn('Could not play the inbox chime', { error }));
  return true;
});
