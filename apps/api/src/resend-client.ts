import { NO_SUBJECT, RESEND_RECEIVING_URL, type ResendNotice } from '@cuewise/shared';

const RESEND_API = 'https://api.resend.com';
const RESEND_INBOXES_URL = 'https://resend.com/inboxes';
const REQUEST_TIMEOUT_MS = 15_000;
export const RESEND_FEED_SIZE = 50;
// Each inbox costs a request against Resend's per-key rate limit, so only the first few are read.
const MAX_INBOXES = 5;
const THREADS_PER_INBOX = 20;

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

function inboxUrl(address: string): string {
  if (address === '') {
    return RESEND_RECEIVING_URL;
  }
  return `${RESEND_INBOXES_URL}/${encodeURIComponent(address).replaceAll('%40', '@')}`;
}

function receivedAt(value: unknown): number {
  const at = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(at) ? at : 0;
}

function toNotice(item: unknown): ResendNotice | null {
  if (typeof item !== 'object' || item === null) {
    return null;
  }
  const email = item as ReceivedEmail;
  if (typeof email.id !== 'string' || email.id === '') {
    return null;
  }
  const address = recipient(email.to);
  return {
    id: email.id,
    sender: nonEmpty(email.from, 'Unknown sender'),
    subject: nonEmpty(email.subject, NO_SUBJECT),
    receivedAt: receivedAt(email.created_at),
    // Outside an inbox, Resend has no thread to open, so the link reaches the inbox page.
    url: inboxUrl(address),
    ...(address !== '' && { to: address.slice(0, 320) }),
  };
}

interface InboxThread {
  id?: unknown;
  from?: unknown;
  subject?: unknown;
  received_at?: unknown;
}

function threadNotice(address: string, item: unknown): ResendNotice | null {
  if (typeof item !== 'object' || item === null) {
    return null;
  }
  const thread = item as InboxThread;
  if (typeof thread.id !== 'string' || thread.id === '') {
    return null;
  }
  const at = receivedAt(thread.received_at);
  return {
    // A reply keeps the thread id, so its activity time makes each new message its own notice.
    id: `${thread.id}:${at}`,
    sender: nonEmpty(thread.from, 'Unknown sender'),
    subject: nonEmpty(thread.subject, NO_SUBJECT),
    receivedAt: at,
    url: `${inboxUrl(address)}/${encodeURIComponent(thread.id)}`,
    to: address.slice(0, 320),
  };
}

function getResend(fetchFn: ResendFetch, apiKey: string, path: string): Promise<Response> {
  return fetchFn(`${RESEND_API}${path}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function readResend(fetchFn: ResendFetch, apiKey: string, path: string): Promise<Response> {
  const res = await getResend(fetchFn, apiKey, path);
  if (res.status === 401 || res.status === 403) {
    throw new ResendKeyRejectedError(`Resend refused the API key (${res.status})`);
  }
  return res;
}

async function dataOf(res: Response): Promise<unknown[] | null> {
  const body = res.ok ? await res.json<{ data?: unknown }>().catch(() => null) : null;
  return Array.isArray(body?.data) ? body.data : null;
}

/**
 * Threads across the key's inboxes, or null to fall back to the received list: the account has no
 * inboxes, or the inbox endpoints answered with an error. Only the received list judges the key,
 * since a refusal deletes it and an inbox endpoint may refuse for other reasons.
 */
async function listInboxThreads(
  fetchFn: ResendFetch,
  apiKey: string,
  limit: number
): Promise<ResendNotice[] | null> {
  const inboxes = await dataOf(await getResend(fetchFn, apiKey, `/inboxes?limit=${MAX_INBOXES}`));
  const addresses = (inboxes ?? []).flatMap((inbox) => {
    const address = (inbox as { email_address?: unknown } | null)?.email_address;
    return typeof address === 'string' && address !== '' ? [address] : [];
  });
  if (addresses.length === 0) {
    return null;
  }
  const notices: ResendNotice[] = [];
  // One inbox at a time, so a burst never trips Resend's per-second limit.
  for (const address of addresses) {
    const path = `/inboxes/${encodeURIComponent(address)}/threads?limit=${Math.min(limit, THREADS_PER_INBOX)}`;
    const threads = await dataOf(await getResend(fetchFn, apiKey, path));
    if (threads === null) {
      return null;
    }
    notices.push(
      ...threads
        .map((thread) => threadNotice(address, thread))
        .filter((notice): notice is ResendNotice => notice !== null)
    );
  }
  return notices.sort((a, b) => b.receivedAt - a.receivedAt).slice(0, limit);
}

/**
 * The newest received emails in the key's Resend account, newest first: one per inbox thread
 * when the account has inboxes, else the plain received list. Throws ResendKeyRejectedError for
 * a refused key; any other throw is Resend being unavailable.
 */
export async function listReceivedEmails(
  fetchFn: ResendFetch,
  apiKey: string,
  limit: number = RESEND_FEED_SIZE
): Promise<ResendNotice[]> {
  const threads = await listInboxThreads(fetchFn, apiKey, limit);
  if (threads !== null) {
    return threads;
  }
  const res = await readResend(fetchFn, apiKey, `/emails/receiving?limit=${limit}`);
  const data = await dataOf(res);
  if (data === null) {
    throw new Error(`Resend answered ${res.status} with no email list`);
  }
  return data.map(toNotice).filter((notice): notice is ResendNotice => notice !== null);
}
