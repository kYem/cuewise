const encoder = new TextEncoder();

// Svix's own default: a captured delivery cannot be replayed once this window has passed.
export const WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

const MAX_SENDER_LENGTH = 320;
const MAX_SUBJECT_LENGTH = 500;

export interface SvixHeaders {
  id: string | undefined;
  timestamp: string | undefined;
  signature: string | undefined;
}

export interface InboxEmail {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Checks a Svix-signed Resend delivery against the endpoint's `whsec_` signing secret. */
export async function verifyResendSignature(
  secret: string,
  headers: SvixHeaders,
  body: string,
  now: number
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) {
    return false;
  }
  if (Math.abs(now - Number(timestamp) * 1000) > WEBHOOK_TOLERANCE_MS) {
    return false;
  }
  const keyBytes = decodeBase64(secret.replace(/^whsec_/, ''));
  if (keyBytes === null || keyBytes.length === 0) {
    return false;
  }
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const signed = encoder.encode(`${id}.${timestamp}.${body}`);
  // A rotated secret is sent alongside the old one, so any one listed signature may match.
  for (const entry of signature.split(' ')) {
    const [version, value] = entry.split(',');
    const candidate = version === 'v1' && value ? decodeBase64(value) : null;
    if (candidate !== null && (await crypto.subtle.verify('HMAC', key, candidate, signed))) {
      return true;
    }
  }
  return false;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function text(value: unknown, maxLength: number): string | null {
  return typeof value === 'string' && value !== '' ? value.slice(0, maxLength) : null;
}

function sender(value: unknown): string | null {
  const named = asObject(value);
  if (named !== null) {
    return text(named.name, MAX_SENDER_LENGTH) ?? text(named.email, MAX_SENDER_LENGTH);
  }
  return text(value, MAX_SENDER_LENGTH);
}

function timestamp(value: unknown, fallback: number): number {
  const parsed = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * The new email a delivery announces, or null for any other event. Reads both the GA receiving
 * event and the Inboxes one, which nests the email one level down.
 */
export function receivedEmail(event: unknown, now: number): InboxEmail | null {
  const root = asObject(event);
  const data = asObject(root?.data);
  if (root === null || data === null) {
    return null;
  }
  const email =
    root.type === 'email.received'
      ? { ...data, id: data.email_id, received_at: data.created_at }
      : root.type === 'inbox.email.received'
        ? asObject(data.email)
        : null;
  const id = text(email?.id, 128);
  if (email === null || id === null) {
    return null;
  }
  return {
    id,
    sender: sender(email.from) ?? 'Unknown sender',
    subject: text(email.subject, MAX_SUBJECT_LENGTH) ?? '(no subject)',
    receivedAt: timestamp(email.received_at, now),
  };
}
