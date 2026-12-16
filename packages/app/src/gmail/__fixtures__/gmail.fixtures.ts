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
  /** Listed, but deleted before its own read. */
  deleted?: boolean;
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

/**
 * A Gmail API over a fixed unread inbox (newest first). `status` overrides every answer;
 * `statuses` overrides the first answers, one each, then the inbox answers.
 */
export function fakeGmail(inbox: FakeMessage[], status?: number, statuses: number[] = []) {
  const queued = [...statuses];
  const fetchFn = vi.fn(
    async (input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      const url = new URL(String(input));
      const override = queued.shift() ?? status;
      if (override !== undefined) {
        return json({}, override);
      }
      if (url.hostname === 'oauth2.googleapis.com') {
        return json({});
      }
      if (url.pathname.endsWith('/profile')) {
        return json({ emailAddress: EMAIL });
      }
      if (url.pathname.endsWith('/messages')) {
        const limit = Number(url.searchParams.get('maxResults'));
        return json({
          messages: inbox.slice(0, limit).map(({ id }) => ({ id, threadId: `t_${id}` })),
          ...(inbox.length > limit && { nextPageToken: 'page-2' }),
        });
      }
      const id = decodeURIComponent(url.pathname.split('/').at(-1) ?? '');
      const message = inbox.find((candidate) => candidate.id === id);
      if (message === undefined || message.deleted) {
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
    }
  );
  return fetchFn;
}

/** A host over a fake Gmail, already connected unless `connected` is false. */
export async function gmailHost(
  inbox: FakeMessage[],
  options: {
    auth?: ReturnType<typeof fakeAuth>;
    status?: number;
    statuses?: number[];
    connected?: boolean;
    grantShared?: boolean;
  } = {}
) {
  const auth = options.auth ?? fakeAuth();
  const fetchFn = fakeGmail(inbox, options.status, options.statuses);
  const host = createGmailInboxHost({
    auth,
    fetchFn,
    grantShared: async () => options.grantShared ?? false,
  });
  if (options.connected !== false) {
    await createGmailInboxHost({ auth: fakeAuth(), fetchFn: fakeGmail([]) }).connect();
  }
  return { host, auth, fetchFn };
}
