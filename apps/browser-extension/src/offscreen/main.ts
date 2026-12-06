import { playStartSound } from '@cuewise/app/toolbar-overview';
import { isInboxChimeMessage } from '../inbox/inbox-chime';

chrome.runtime.onMessage.addListener((msg) => {
  if (isInboxChimeMessage(msg)) {
    playStartSound('gentle');
  }
  return false;
});
