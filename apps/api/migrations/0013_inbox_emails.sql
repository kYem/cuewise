-- New-mail notices from the operator's Resend inbox. Envelope metadata only; the body stays in Resend.
CREATE TABLE inbox_emails (
  id          TEXT PRIMARY KEY,
  sender      TEXT NOT NULL,
  subject     TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
CREATE INDEX inbox_emails_received_idx ON inbox_emails (received_at);
