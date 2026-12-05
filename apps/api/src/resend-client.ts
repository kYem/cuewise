import type { ResendNotice } from '@cuewise/shared';

const RESEND_API = 'https://api.resend.com';
const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';
const REQUEST_TIMEOUT_MS = 15_000;
export const RESEND_FEED_SIZE = 50;

export type ResendFetch = (url: string, init: RequestInit) => Promise<Response>;

/** Resend refused the key: revoked, mistyped, or a sending-only key that cannot read mail. */
export class ResendKeyRejectedError extends Error {
  override readonly name = 'ResendKeyRejectedError';
}

/** Resend was unreachable or answered something unusable. Retryable. */
export class ResendUnavailableError extends Error {
  override readonly name = 'ResendUnavailableError';
}

interface ReceivedEmail {
  id?: unknown;
  from?: unknown;
  subject?: unknown;
  created_at?: unknown;
}

function nonEmpty(value: unknown, fallback: string): string {
  return typeof value === 'string' && value !== '' ? value.slice(0, 500) : fallback;
}

function toNotice(email: ReceivedEmail): ResendNotice | null {
  if (typeof email.id !== 'string' || email.id === '') {
    return null;
  }
  const receivedAt = typeof email.created_at === 'string' ? Date.parse(email.created_at) : NaN;
  return {
    id: email.id,
    sender: nonEmpty(email.from, 'Unknown sender'),
    subject: nonEmpty(email.subject, '(no subject)'),
    receivedAt: Number.isFinite(receivedAt) ? receivedAt : 0,
    url: `${RESEND_RECEIVING_URL}/${encodeURIComponent(email.id)}`,
  };
}

/** The newest received emails in the key's Resend account, newest first. */
export async function listReceivedEmails(
  fetchFn: ResendFetch,
  apiKey: string,
  limit: number = RESEND_FEED_SIZE
): Promise<ResendNotice[]> {
  let res: Response;
  try {
    res = await fetchFn(`${RESEND_API}/emails/receiving?limit=${limit}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new ResendUnavailableError('Resend could not be reached', { cause });
  }
  if (res.status === 401 || res.status === 403) {
    throw new ResendKeyRejectedError(`Resend refused the API key (${res.status})`);
  }
  if (!res.ok) {
    throw new ResendUnavailableError(`Resend answered ${res.status}`);
  }
  let body: { data?: unknown };
  try {
    body = await res.json();
  } catch {
    throw new ResendUnavailableError('Resend answered a body that is not JSON');
  }
  if (!Array.isArray(body.data)) {
    throw new ResendUnavailableError('Resend answered no email list');
  }
  return body.data
    .map((email: ReceivedEmail) => toNotice(email))
    .filter((notice): notice is ResendNotice => notice !== null);
}
