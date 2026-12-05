export const RESEND_API_ORIGIN = 'https://api.resend.com';
const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';
const PAGE_SIZE = 50;
const REQUEST_TIMEOUT_MS = 15_000;

/** A new-mail notice; `url` opens the email in the Resend dashboard. */
export interface InboxEmailNotice {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
  url: string;
}

/** Resend refused the key: revoked, mistyped, or a sending-only key that cannot list mail. */
export class ResendKeyRejectedError extends Error {
  override readonly name = 'ResendKeyRejectedError';
}

/** Resend was unreachable or answered something unusable; the next poll retries. */
export class ResendUnavailableError extends Error {
  override readonly name = 'ResendUnavailableError';
}

interface ReceivedEmail {
  id?: unknown;
  from?: unknown;
  subject?: unknown;
  created_at?: unknown;
}

function toNotice(email: ReceivedEmail): InboxEmailNotice | null {
  if (typeof email.id !== 'string' || email.id === '') {
    return null;
  }
  const receivedAt = typeof email.created_at === 'string' ? Date.parse(email.created_at) : NaN;
  return {
    id: email.id,
    sender: typeof email.from === 'string' && email.from !== '' ? email.from : 'Unknown sender',
    subject:
      typeof email.subject === 'string' && email.subject !== '' ? email.subject : '(no subject)',
    receivedAt: Number.isFinite(receivedAt) ? receivedAt : 0,
    url: `${RESEND_RECEIVING_URL}/${encodeURIComponent(email.id)}`,
  };
}

/** The newest received emails, newest first, read with the user's own API key. */
export async function listReceivedEmails(
  apiKey: string,
  fetchFn: typeof fetch = fetch.bind(globalThis)
): Promise<InboxEmailNotice[]> {
  let res: Response;
  try {
    res = await fetchFn(`${RESEND_API_ORIGIN}/emails/receiving?limit=${PAGE_SIZE}`, {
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
    .filter((notice): notice is InboxEmailNotice => notice !== null);
}
