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
  /** The provider's thread, for actions on it; absent when the provider has none. */
  threadId?: string;
}

/** `trash` moves mail to the provider's trash, which it empties on its own schedule. */
export type InboxAction = 'read' | 'trash';

/** `more` when the provider holds unread mail past what was read. */
export interface UnreadTotal {
  count: number;
  more: boolean;
}

export type InboxFeed =
  | {
      kind: 'emails';
      emails: InboxNotice[];
      /** The connected account's own address, where the provider has exactly one. */
      address?: string;
      /** Null where the provider can't tell read mail from unread. */
      unread: UnreadTotal | null;
    }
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
  /** Absent where the provider's mail can only be read. */
  act?(email: InboxNotice, action: InboxAction): Promise<void>;
}
