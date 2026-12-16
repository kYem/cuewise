import {
  NO_SUBJECT,
  RESEND_RECEIVING_URL,
  type ResendNotice,
  type ResendNotices,
  type ResendThreadAct,
} from '@cuewise/shared';
import { ProviderAuthError, ProviderUnavailableError, retryAfterOf } from './oauth/provider-errors';
import type { OAuthFetch } from './oauth/token-client';

const RESEND_API = 'https://api.resend.com';
const RESEND_INBOXES_URL = 'https://resend.com/inboxes';
const REQUEST_TIMEOUT_MS = 15_000;
const RESEND_FEED_SIZE = 50;
// Each inbox costs a request against Resend's per-token rate limit, so only the first few are read.
const MAX_INBOXES = 5;
const THREADS_PER_INBOX = 20;

export type ResendFetch = OAuthFetch;

/** Resend refused the token: expired, revoked, or scoped to sending only. */
export class ResendAuthError extends ProviderAuthError {
  override readonly name = 'ResendAuthError';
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
  read?: unknown;
}

function threadNotice(address: string, item: unknown): ResendNotice | null {
  if (typeof item !== 'object' || item === null) {
    return null;
  }
  const thread = item as InboxThread;
  if (typeof thread.id !== 'string' || thread.id === '' || thread.read === true) {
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
    threadId: thread.id,
  };
}

/** Every Resend call: bearer auth, a timeout, and a request that never completes as an outage. */
async function callResend(
  fetchFn: ResendFetch,
  token: string,
  path: string,
  { method = 'GET', body }: { method?: string; body?: unknown } = {}
): Promise<Response> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  try {
    return await fetchFn(`${RESEND_API}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : 'unknown';
    throw new ProviderUnavailableError(`resend request did not complete (${name})`);
  }
}

function outage(res: Response, detail: string): ProviderUnavailableError {
  return new ProviderUnavailableError(`Resend answered ${res.status} ${detail}`, {
    status: res.status,
    retryAfter: retryAfterOf(res),
  });
}

async function readResend(fetchFn: ResendFetch, token: string, path: string): Promise<Response> {
  const res = await callResend(fetchFn, token, path);
  if (res.status === 401 || res.status === 403) {
    throw new ResendAuthError(`resend refused the token (${res.status})`);
  }
  return res;
}

interface ResendPage {
  data: unknown[];
  hasMore: boolean;
}

async function pageOf(res: Response): Promise<ResendPage | null> {
  const body = res.ok
    ? await res.json<{ data?: unknown; has_more?: unknown }>().catch(() => null)
    : null;
  return Array.isArray(body?.data) ? { data: body.data, hasMore: body.has_more === true } : null;
}

async function dataOf(res: Response): Promise<unknown[] | null> {
  return (await pageOf(res))?.data ?? null;
}

// Resend allows a team about two requests a second, shared with its own sending.
const REQUEST_GAP_MS = 500;

function unlessUnavailable(res: Response): Response {
  if (res.status === 429 || res.status >= 500) {
    throw outage(res, 'to an inbox list');
  }
  return res;
}

function toInbox(item: unknown): { address: string; unread: number } | null {
  const inbox = item as { email_address?: unknown; unread?: unknown } | null;
  if (typeof inbox?.email_address !== 'string' || inbox.email_address === '') {
    return null;
  }
  return {
    address: inbox.email_address,
    unread: typeof inbox.unread === 'number' ? inbox.unread : 0,
  };
}

// An outage throws: the received list uses other ids, so switching to it would re-announce mail.
// Null falls back to the received list. Only that list judges the token, since a refusal deletes
// the grant and an inbox endpoint may refuse for other reasons.
async function listInboxThreads(
  fetchFn: ResendFetch,
  token: string,
  limit: number,
  pause: (ms: number) => Promise<void>
): Promise<ResendNotices | null> {
  const page = await pageOf(
    unlessUnavailable(await callResend(fetchFn, token, `/inboxes?limit=${MAX_INBOXES}`))
  );
  const inboxes = (page?.data ?? []).map(toInbox).filter((inbox) => inbox !== null);
  if (inboxes.length === 0) {
    return null;
  }
  const notices: ResendNotice[] = [];
  for (const { address } of inboxes) {
    await pause(REQUEST_GAP_MS);
    const path = `/inboxes/${encodeURIComponent(address)}/threads?read=false&limit=${Math.min(limit, THREADS_PER_INBOX)}`;
    const threads = await dataOf(unlessUnavailable(await callResend(fetchFn, token, path)));
    if (threads === null) {
      return null;
    }
    notices.push(
      ...threads
        .map((thread) => threadNotice(address, thread))
        .filter((notice): notice is ResendNotice => notice !== null)
    );
  }
  return {
    emails: notices.sort((a, b) => b.receivedAt - a.receivedAt).slice(0, limit),
    unread: {
      count: inboxes.reduce((sum, { unread }) => sum + unread, 0),
      more: page?.hasMore === true,
    },
  };
}

/** Newest first: one per inbox thread when the account has inboxes, else the plain received list. */
export async function listReceivedEmails(
  fetchFn: ResendFetch,
  token: string,
  limit: number = RESEND_FEED_SIZE,
  pause: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
): Promise<ResendNotices> {
  const threads = await listInboxThreads(fetchFn, token, limit, pause);
  if (threads !== null) {
    return threads;
  }
  const res = await readResend(fetchFn, token, `/emails/receiving?limit=${limit}`);
  const data = await dataOf(res);
  if (data === null) {
    throw outage(res, 'with no email list');
  }
  return {
    emails: data.map(toNotice).filter((notice): notice is ResendNotice => notice !== null),
    unread: null,
  };
}

/** A refused token renews like a read; a missing thread is an error, so a wrong path shows. */
export async function actOnThread(
  fetchFn: ResendFetch,
  token: string,
  { inbox, threadId, action }: ResendThreadAct
): Promise<void> {
  const path = `/inboxes/${encodeURIComponent(inbox)}/threads/${encodeURIComponent(threadId)}`;
  const res = await callResend(
    fetchFn,
    token,
    path,
    action === 'read' ? { method: 'PATCH', body: { read: true } } : { method: 'DELETE' }
  );
  if (res.status === 401) {
    throw new ResendAuthError('resend refused the token (401)');
  }
  if (!res.ok) {
    throw outage(res, `to a thread ${action}`);
  }
}
