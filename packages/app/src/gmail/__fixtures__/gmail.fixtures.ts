import { vi } from 'vitest';
import { type GmailAuth, GmailAuthRequiredError } from '../gmail-auth';
import { createGmailInboxHost } from '../gmail-inbox-host';

export const EMAIL = 'kes@example.com';

export interface FakeMessage {
  id: string;
  threadId?: string;
  from?: string;
  subject?: string;
  internalDate?: number;
}

export function fakeAuth(overrides: Partial<GmailAuth> = {}) {
  return {
    requestAccess: vi.fn<GmailAuth['requestAccess']>(async () => true),
    token: vi.fn<GmailAuth['token']>(async () => 'token-1'),
    forget: vi.fn<GmailAuth['forget']>(async () => {}),
    ...overrides,
  };
}

export function noGrant() {
  return vi.fn<GmailAuth['token']>(async () => {
    throw new GmailAuthRequiredError('OAuth2 not granted or revoked.');
  });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** A Gmail API over a fixed unread inbox (newest first); `status` overrides every answer. */
export function fakeGmail(inbox: FakeMessage[], status?: number) {
  const fetchFn = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
    const url = new URL(String(input));
    if (status !== undefined) {
      return json({}, status);
    }
    if (url.hostname === 'oauth2.googleapis.com') {
      return json({});
    }
    if (url.pathname.endsWith('/profile')) {
      return json({ emailAddress: EMAIL });
    }
    if (url.pathname.endsWith('/messages')) {
      return json({ messages: inbox.map(({ id }) => ({ id, threadId: `t_${id}` })) });
    }
    const id = decodeURIComponent(url.pathname.split('/').at(-1) ?? '');
    const message = inbox.find((candidate) => candidate.id === id);
    if (message === undefined) {
      return json({}, 404);
    }
    const headers = [
      ...(message.from === undefined ? [] : [{ name: 'From', value: message.from }]),
      ...(message.subject === undefined ? [] : [{ name: 'Subject', value: message.subject }]),
    ];
    return json({
      id: message.id,
      threadId: message.threadId ?? `t_${message.id}`,
      internalDate: String(message.internalDate ?? 1_000),
      payload: { headers },
    });
  });
  return fetchFn;
}

/** A host over a fake Gmail, already connected unless `connected` is false. */
export async function gmailHost(
  inbox: FakeMessage[],
  options: { auth?: ReturnType<typeof fakeAuth>; status?: number; connected?: boolean } = {}
) {
  const auth = options.auth ?? fakeAuth();
  const fetchFn = fakeGmail(inbox, options.status);
  const host = createGmailInboxHost({ auth, fetchFn });
  if (options.connected !== false) {
    await createGmailInboxHost({ auth: fakeAuth(), fetchFn: fakeGmail([]) }).connect();
  }
  return { host, auth, fetchFn };
}
