// Build-time feature flags, read from the Vite env each host bundles.

/** Whether this build ships the Notion integration; off unless a client id was supplied. */
export function isNotionEnabled(): boolean {
  return (import.meta.env.VITE_NOTION_CLIENT_ID ?? '').trim() !== '';
}

/** Whether this build ships Gmail new-email notifications. */
export function isGmailInboxEnabled(): boolean {
  return import.meta.env.VITE_GMAIL_INBOX === 'true';
}
