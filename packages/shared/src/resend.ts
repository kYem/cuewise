import type { InboxAction, InboxNotice } from './inbox';

// Wire types of the `/v1/integrations/resend` routes as the clients read them.

/** Resend's dashboard list of received mail; `/<id>` opens one email. */
export const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';

/** One received email; `url` opens it in the Resend dashboard. */
export type ResendNotice = InboxNotice;

/** `POST /v1/integrations/resend/threads/act`: answers 204. */
export interface ResendThreadAct {
  inbox: string;
  threadId: string;
  action: InboxAction;
}

/** `GET /v1/integrations/resend/emails`: the newest received emails, newest first, and the inboxes they came from. */
export interface ResendNotices {
  emails: ResendNotice[];
  /** The inbox addresses read; empty when the account has none and all received mail is read. */
  inboxes: string[];
  /** Resend has more inboxes than Cuewise reads. */
  moreInboxes: boolean;
}
