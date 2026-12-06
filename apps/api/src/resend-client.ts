import { RESEND_RECEIVING_URL, type ResendNotice } from '@cuewise/shared';

const RESEND_API = 'https://api.resend.com';
const RESEND_INBOXES_URL = 'https://resend.com/inboxes';
const REQUEST_TIMEOUT_MS = 15_000;
export const RESEND_FEED_SIZE = 50;

export type ResendFetch = (url: string, init: RequestInit) => Promise<Response>;

/** Resend refused the key: revoked, mistyped, or a sending-only key that cannot read mail. */
export class ResendKeyRejectedError extends Error {
  override readonly name = 'ResendKeyRejectedError';
}

interface ReceivedEmail {
  id?: unknown;
  to?: unknown;
  from?: unknown;
  subject?: unknown;
  created_at?: unknown;
}

function nonEmpty(value: unknown, fallback: string): string {
  return typeof value === 'string' && value !== '' ? value.slice(0, 500) : fallback;
}

function recipient(to: unknown): string {
  const first = Array.isArray(to) ? to.find((entry) => typeof entry === 'string') : undefined;
  return typeof first === 'string' ? (/<([^>]+)>/.exec(first)?.[1] ?? first).trim() : '';
}

/** Resend's dashboard opens a received email under the inbox address it was sent to. */
function dashboardUrl(address: string, id: string): string {
  if (address === '') {
    return RESEND_RECEIVING_URL;
  }
  return `${RESEND_INBOXES_URL}/${encodeURIComponent(address).replaceAll('%40', '@')}/${encodeURIComponent(id)}`;
}

function toNotice(item: unknown): ResendNotice | null {
  if (typeof item !== 'object' || item === null) {
    return null;
  }
  const email = item as ReceivedEmail;
  if (typeof email.id !== 'string' || email.id === '') {
    return null;
  }
  const receivedAt = typeof email.created_at === 'string' ? Date.parse(email.created_at) : NaN;
  const address = recipient(email.to);
  return {
    id: email.id,
    sender: nonEmpty(email.from, 'Unknown sender'),
    subject: nonEmpty(email.subject, '(no subject)'),
    receivedAt: Number.isFinite(receivedAt) ? receivedAt : 0,
    url: dashboardUrl(address, email.id),
    ...(address !== '' && { to: address.slice(0, 320) }),
  };
}

/**
 * The newest received emails in the key's Resend account, newest first. Throws
 * ResendKeyRejectedError for a refused key; any other throw is Resend being unavailable.
 */
export async function listReceivedEmails(
  fetchFn: ResendFetch,
  apiKey: string,
  limit: number = RESEND_FEED_SIZE
): Promise<ResendNotice[]> {
  const res = await fetchFn(`${RESEND_API}/emails/receiving?limit=${limit}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (res.status === 401 || res.status === 403) {
    throw new ResendKeyRejectedError(`Resend refused the API key (${res.status})`);
  }
  const body = res.ok ? await res.json<{ data?: unknown }>() : null;
  if (!Array.isArray(body?.data)) {
    throw new Error(`Resend answered ${res.status} with no email list`);
  }
  return body.data.map(toNotice).filter((notice): notice is ResendNotice => notice !== null);
}
