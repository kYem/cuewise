import type { InboxEmail } from './resend-webhook';

// Longer than any gap between a device's polls, short enough that nothing piles up.
export const INBOX_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;
export const INBOX_FEED_LIMIT = 50;

interface InboxEmailRow {
  id: string;
  sender: string;
  subject: string;
  received_at: number;
}

export class D1InboxStore {
  constructor(private readonly db: D1Database) {}

  /** Idempotent on the email id, since Resend redelivers until it sees a 2xx. */
  async recordEmail(email: InboxEmail): Promise<void> {
    await this.db
      .prepare(
        'INSERT INTO inbox_emails (id, sender, subject, received_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING'
      )
      .bind(email.id, email.sender, email.subject, email.receivedAt)
      .run();
  }

  async listRecent(limit: number = INBOX_FEED_LIMIT): Promise<InboxEmail[]> {
    const { results } = await this.db
      .prepare(
        'SELECT id, sender, subject, received_at FROM inbox_emails ORDER BY received_at DESC, id LIMIT ?'
      )
      .bind(limit)
      .all<InboxEmailRow>();
    return results.map((row) => ({
      id: row.id,
      sender: row.sender,
      subject: row.subject,
      receivedAt: row.received_at,
    }));
  }

  async purgeOlderThan(cutoff: number): Promise<number> {
    const result = await this.db
      .prepare('DELETE FROM inbox_emails WHERE received_at < ?')
      .bind(cutoff)
      .run();
    return result.meta.changes;
  }
}
