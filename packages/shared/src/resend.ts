import type { InboxNotice } from './inbox';

// Wire types of the `/v1/integrations/resend` routes as the clients read them.

/** Resend's dashboard list of received mail; `/<id>` opens one email. */
export const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';

/** One received email; `url` opens it in the Resend dashboard. */
export type ResendNotice = InboxNotice;

/** `GET /v1/integrations/resend/emails`: the newest received emails, newest first. */
export interface ResendNotices {
  emails: ResendNotice[];
}
