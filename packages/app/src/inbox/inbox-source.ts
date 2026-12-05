export type InboxProviderId = 'resend' | 'gmail';

/** One received email, metadata only; `url` opens it in the provider's own web UI. */
export interface InboxNotice {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
  url: string;
}

/** The provider no longer accepts the stored credentials; the user has to connect again. */
export class InboxReauthRequiredError extends Error {
  override readonly name = 'InboxReauthRequiredError';
}

/** One inbox the watcher polls. */
export interface InboxSource {
  readonly id: InboxProviderId;
  readonly label: string;
  /**
   * The newest emails, newest first; null when nothing is connected or no session can ask.
   * Rejects with InboxReauthRequiredError once the provider dropped the credentials.
   */
  list(): Promise<InboxNotice[] | null>;
  /** Opened by a summary notification, or when an email's own link is gone. */
  readonly listUrl: string;
  /** Opened by the "connect again" notification. */
  readonly reauthUrl: string;
  readonly reauthMessage: { title: string; body: string };
}
