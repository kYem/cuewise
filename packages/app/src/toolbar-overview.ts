// What the extension's popup, badge and inbox wiring need, without pulling in the whole app.

export { InboxProviderLogo } from './components/InboxProviderLogo';
export { EmailRow, inboxAddressLabel } from './components/InboxWidget';
export {
  livePrompts,
  type ReminderAnswer,
  ReminderPromptBody,
} from './components/reminders/ReminderPromptCard';
export {
  INBOX_SECTION_ID,
  type InboxSettingsHosts,
} from './components/settings/InboxSettingsSection';
export { createGmailInboxHost } from './gmail/gmail-inbox-host';
export { createGmailInboxSource } from './gmail/gmail-inbox-source';
export { type InboxSound, inboxStateKey } from './inbox/inbox-watcher';
export {
  countInboxes,
  emptyInboxNote,
  hasMoreMail,
  INBOX_SEEN_KEY,
  type InboxWidgetEntry,
  inboxEmailAction,
  inboxWidgetSources,
  mailCountLabel,
  markInboxSeen,
  newestReceivedAt,
  offerInboxWidget,
  readInboxSeen,
  readInboxSeenAt,
  readInboxWidget,
  requestInboxCheck,
  totalMail,
  type WidgetSource,
} from './inbox/inbox-widget';
export { createResendInboxSource } from './resend/resend-inbox-source';
export { useReminderPromptStore } from './stores/reminder-prompt-store';
export { isGmailInboxEnabled } from './utils/feature-flags';
export { formatReminderClock } from './utils/reminder-date-utils';
export { playInboxSound, resumeAudio } from './utils/sounds';
