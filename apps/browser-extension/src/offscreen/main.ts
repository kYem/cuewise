import { playStartSound, resumeAudio } from '@cuewise/app/toolbar-overview';
import { isInboxChimeMessage } from '../inbox/inbox-chime';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!isInboxChimeMessage(msg)) {
    return false;
  }
  resumeAudio().then((state) => {
    playStartSound(msg.sound);
    sendResponse({ state });
  });
  return true;
});
