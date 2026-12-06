export type InboxProviderId = 'resend' | 'gmail';

/** What a provider's empty subject becomes, so the widget can tell it from a real one. */
export const NO_SUBJECT = '(no subject)';

/** One received email, metadata only; `url` opens it in the provider's own web UI. */
export interface InboxNotice {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
  url: string;
  /** The inbox address it was sent to; absent from a server older than this field. */
  to?: string;
}

export type InboxFeed =
  | { kind: 'emails'; emails: InboxNotice[] }
  /** Nothing connected, or no session can ask. */
  | { kind: 'not-connected' }
  | { kind: 'reauth' };

export interface InboxSource {
  readonly id: InboxProviderId;
  readonly label: string;
  /** The newest emails come newest first. */
  list(): Promise<InboxFeed>;
  /** Opened by a summary notification, or when an email's own link is gone. */
  readonly listUrl: string;
  /** Opened by the "connect again" notification; null leaves it to the host's own settings. */
  readonly reauthUrl: string | null;
  readonly reauthMessage: { title: string; body: string };
}
