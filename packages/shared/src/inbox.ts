export type InboxProviderId = 'resend' | 'gmail';

/** One received email, metadata only; `url` opens it in the provider's own web UI. */
export interface InboxNotice {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
  url: string;
}

/** What one look at an inbox found. */
export type InboxFeed =
  | { kind: 'emails'; emails: InboxNotice[] }
  /** Nothing connected, or no session can ask. */
  | { kind: 'not-connected' }
  /** The provider no longer accepts the stored credentials; the user has to connect again. */
  | { kind: 'reauth' };

/** One inbox the watcher polls. */
export interface InboxSource {
  readonly id: InboxProviderId;
  readonly label: string;
  /** The newest emails come newest first. */
  list(): Promise<InboxFeed>;
  /** Opened by a summary notification, or when an email's own link is gone. */
  readonly listUrl: string;
  /** Opened by the "connect again" notification. */
  readonly reauthUrl: string;
  readonly reauthMessage: { title: string; body: string };
}
