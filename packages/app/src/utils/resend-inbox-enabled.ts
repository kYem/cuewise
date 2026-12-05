/** Build-time feature flag for Resend new-email notifications. */
export function isResendInboxEnabled(): boolean {
  return import.meta.env.VITE_RESEND_INBOX === 'true';
}
