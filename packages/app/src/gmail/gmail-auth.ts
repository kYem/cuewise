/** Google refused to mint a token without the user: never granted, revoked, or signed out. */
export class GmailAuthRequiredError extends Error {
  override readonly name = 'GmailAuthRequiredError';
}

/** The user closed or declined Google's consent. */
export class GmailConsentDeclinedError extends Error {
  override readonly name = 'GmailConsentDeclinedError';
}

/** How a host gets Google tokens for the read-only Gmail scope. */
export interface GmailAuth {
  /** Asks for any browser permission the token needs; call it straight from the click. */
  requestAccess(): Promise<boolean>;
  /**
   * A token for `gmail.metadata`. `interactive` only from a click. Rejects
   * GmailAuthRequiredError when no grant is left, GmailConsentDeclinedError on a "no".
   * Hosts with `cancel` call `onApproved` once Google sends the user back; `cancel` stops there.
   */
  token(interactive: boolean, onApproved?: () => void): Promise<string>;
  /** Drops a cached token so the next call mints a fresh one. */
  forget(token: string): Promise<void>;
  /** Deletes a grant the host stores itself, on disconnect. */
  clear?(): Promise<void>;
  /** Ends a pending interactive `token()` with GmailConsentDeclinedError. */
  cancel?(): void;
}

export const GMAIL_METADATA_SCOPE = 'https://www.googleapis.com/auth/gmail.metadata';
