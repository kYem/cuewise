// Build-time feature flags, read from the Vite env each host bundles.

/** Whether this build ships the Notion integration; off unless a client id was supplied. */
export function isNotionEnabled(): boolean {
  return (import.meta.env.VITE_NOTION_CLIENT_ID ?? '').trim() !== '';
}

/** Whether this build ships Resend new-email notifications. */
export function isResendInboxEnabled(): boolean {
  return import.meta.env.VITE_RESEND_INBOX === 'true';
}
