// What the extension's toolbar popup and badge need, without pulling in the whole app.
export { EmailRow, shortAddress } from './components/InboxWidget';
export {
  type LivePrompt,
  livePrompts,
  type ReminderAnswer,
  ReminderPromptBody,
} from './components/reminders/ReminderPromptCard';
export type { InboxSettingsHosts } from './components/settings/InboxSettingsSection';
export { createGmailInboxHost } from './gmail/gmail-inbox-host';
export { createGmailInboxSource } from './gmail/gmail-inbox-source';
export { INBOX_RECENT_KEPT, inboxStateKey } from './inbox/inbox-watcher';
export {
  countNewMail,
  INBOX_SEEN_KEY,
  type InboxWidgetEntry,
  markInboxSeen,
  newestReceivedAt,
  offerInboxWidget,
  readInboxSeenAt,
  readInboxWidget,
  requestInboxCheck,
  type WatchingInboxEntry,
  type WidgetSource,
} from './inbox/inbox-widget';
export { createResendInboxSource } from './resend/resend-inbox-source';
export { useReminderPromptStore } from './stores/reminder-prompt-store';
export { isGmailInboxEnabled } from './utils/feature-flags';
export { formatReminderClock } from './utils/reminder-date-utils';
