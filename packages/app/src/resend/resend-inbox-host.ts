import type { ResendNotice } from '@cuewise/shared';

/** The Resend routes of the sync API client, declared structurally so this package stays off it. */
export interface ResendInboxApi {
  /** False when Resend refused the key; nothing is stored then. */
  connectResend(apiKey: string): Promise<boolean>;
  disconnectResend(): Promise<void>;
  /** Null when no key is stored; rejects `provider_reauth_required` once for a key Resend dropped. */
  listResendEmails(): Promise<ResendNotice[] | null>;
}
