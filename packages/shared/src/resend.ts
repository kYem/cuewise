// Wire types of the `/v1/integrations/resend` routes as the clients read them.

/** One received email, metadata only; `url` opens it in the Resend dashboard. */
export interface ResendNotice {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
  url: string;
}

/** `GET /v1/integrations/resend/emails`: the newest received emails, newest first. */
export interface ResendNotices {
  emails: ResendNotice[];
}
