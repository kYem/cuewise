import type { ResendNotice } from '@cuewise/shared';

/** The Resend routes of the sync API client, declared structurally so this package stays off it. */
export interface ResendInboxApi {
  isResendConnected(): Promise<boolean>;
  /** False when Resend refused the key; nothing is stored then. */
  connectResend(apiKey: string): Promise<boolean>;
  disconnectResend(): Promise<void>;
  /** Null when no usable key is stored. */
  listResendEmails(): Promise<ResendNotice[] | null>;
}
