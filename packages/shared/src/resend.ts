import type { InboxAction, InboxNotice } from './inbox';

// Wire types of the `/v1/integrations/resend` routes as the clients read them.

/** Resend's dashboard list of received mail; `/<id>` opens one email. */
export const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';

/** The most the emails route answers with, in all and from any one inbox. */
export const RESEND_FEED_SIZE = 50;
export const RESEND_THREADS_PER_INBOX = 20;

/** One received email; `url` opens it in the Resend dashboard. */
export type ResendNotice = InboxNotice;

/** `POST /v1/integrations/resend/threads/act`: answers 204. */
export interface ResendThreadAct {
  inbox: string;
  threadId: string;
  action: InboxAction;
}

/** `GET /v1/integrations/resend/emails`: the newest received emails, newest first. */
export interface ResendNotices {
  emails: ResendNotice[];
}
