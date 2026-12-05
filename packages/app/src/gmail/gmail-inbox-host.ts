import {
  getStorage,
  type InboxFeed,
  type InboxNotice,
  type KeyValueStore,
  logger,
} from '@cuewise/shared';
import { z } from 'zod/mini';
import { resetInboxWatch } from '../inbox/inbox-watcher';
import { type GmailAuth, GmailAuthRequiredError, GmailConsentDeclinedError } from './gmail-auth';

const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const REQUEST_TIMEOUT_MS = 15_000;
const PAGE_SIZE = 20;
const ACCOUNT_KEY = 'gmailInbox';
const CACHE_KEY = 'gmailInboxCache';

export type GmailConnectResult = 'connected' | 'declined' | 'failed';

export interface GmailAccount {
  email: string;
  /** Google stopped issuing tokens; checks are paused until the user reconnects. */
  needsReconnect: boolean;
}

/** The user's Gmail, read from this device with the read-only metadata scope. */
export interface GmailInboxHost {
  account(): Promise<GmailAccount | null>;
  /** Call straight from the click: it may open a browser permission prompt first. */
  connect(): Promise<GmailConnectResult>;
  disconnect(): Promise<void>;
  /** Newest unread inbox mail; `reauth` only once, then not-connected until reconnected. */
  listUnread(): Promise<InboxFeed>;
}

const profileSchema = z.looseObject({ emailAddress: z.string() });
const listSchema = z.looseObject({
  messages: z.optional(z.array(z.looseObject({ id: z.string() }))),
});
const messageSchema = z.looseObject({
  id: z.string(),
  threadId: z.string(),
  internalDate: z.optional(z.string()),
  payload: z.optional(
    z.looseObject({
      headers: z.optional(z.array(z.looseObject({ name: z.string(), value: z.string() }))),
    })
  ),
});
type GmailMessage = z.infer<typeof messageSchema>;

/** `"Maya Chen" <maya@example.com>` → `Maya Chen`; a bare address stays as it is. */
export function senderName(from: string): string {
  const named = /^\s*"?([^"<]*?)"?\s*<[^>]+>\s*$/.exec(from);
  const name = named?.[1]?.trim();
  if (name) {
    return name;
  }
  return from.replace(/[<>]/g, '').trim() || 'Unknown sender';
}

function header(message: GmailMessage, name: string): string | undefined {
  return message.payload?.headers?.find((entry) => entry.name.toLowerCase() === name)?.value;
}

export function threadUrl(email: string, threadId: string): string {
  return `https://mail.google.com/mail/?authuser=${encodeURIComponent(email)}#inbox/${threadId}`;
}

function toNotice(email: string, message: GmailMessage): InboxNotice {
  const receivedAt = Number(message.internalDate);
  return {
    id: message.id,
    sender: senderName(header(message, 'from') ?? ''),
    subject: header(message, 'subject')?.trim() || '(no subject)',
    receivedAt: Number.isFinite(receivedAt) ? receivedAt : 0,
    url: threadUrl(email, message.threadId),
  };
}

export interface GmailInboxHostDeps {
  auth: GmailAuth;
  fetchFn?: typeof fetch;
  storage?: KeyValueStore;
}

export function createGmailInboxHost(deps: GmailInboxHostDeps): GmailInboxHost {
  const fetchFn = deps.fetchFn ?? fetch.bind(globalThis);
  const storage = () => deps.storage ?? getStorage();
  const readAccount = () => storage().get<GmailAccount>(ACCOUNT_KEY, 'local');

  /** GET with a cached token, retrying once with a fresh one after a 401. */
  async function get(url: string): Promise<unknown> {
    const send = (token: string) =>
      fetchFn(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    let token = await deps.auth.token(false);
    let response = await send(token);
    if (response.status === 401) {
      await deps.auth.forget(token);
      token = await deps.auth.token(false);
      response = await send(token);
    }
    if (response.status === 401) {
      throw new GmailAuthRequiredError('Gmail refused a fresh token');
    }
    if (!response.ok) {
      throw new Error(`Gmail API: ${response.status}`);
    }
    return response.json();
  }

  async function fetchNotices(email: string): Promise<InboxNotice[]> {
    const listed = listSchema.parse(
      await get(`${GMAIL_API}/messages?labelIds=INBOX&labelIds=UNREAD&maxResults=${PAGE_SIZE}`)
    );
    const ids = (listed.messages ?? []).map((message) => message.id);
    const cache = (await storage().get<Record<string, InboxNotice>>(CACHE_KEY, 'local')) ?? {};
    const notices: InboxNotice[] = [];
    for (const id of ids) {
      const known = cache[id];
      if (known !== undefined) {
        notices.push(known);
        continue;
      }
      const message = messageSchema.parse(
        await get(
          `${GMAIL_API}/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`
        )
      );
      notices.push(toNotice(email, message));
    }
    // Only what Gmail still lists, so the cache never outgrows one page.
    await storage().set(CACHE_KEY, Object.fromEntries(notices.map((n) => [n.id, n])), 'local');
    return notices.sort((a, b) => b.receivedAt - a.receivedAt);
  }

  return {
    account: readAccount,

    async connect() {
      try {
        if (!(await deps.auth.requestAccess())) {
          return 'declined';
        }
        await deps.auth.token(true);
        const profile = profileSchema.parse(await get(`${GMAIL_API}/profile`));
        const account: GmailAccount = { email: profile.emailAddress, needsReconnect: false };
        await storage().set(ACCOUNT_KEY, account, 'local');
        await storage().remove(CACHE_KEY, 'local');
        await resetInboxWatch('gmail', storage());
        return 'connected';
      } catch (error) {
        if (error instanceof GmailConsentDeclinedError) {
          return 'declined';
        }
        logger.warn('Could not connect Gmail', { error });
        return 'failed';
      }
    },

    async disconnect() {
      const token = await deps.auth.token(false).catch(() => null);
      if (token !== null) {
        await deps.auth.forget(token);
        await fetchFn(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, {
          method: 'POST',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }).catch((error: unknown) => logger.warn('Could not revoke the Gmail token', { error }));
      }
      await storage().remove(ACCOUNT_KEY, 'local');
      await storage().remove(CACHE_KEY, 'local');
      await resetInboxWatch('gmail', storage());
    },

    async listUnread() {
      const account = await readAccount();
      if (account === null || account.needsReconnect) {
        return { kind: 'not-connected' };
      }
      try {
        return { kind: 'emails', emails: await fetchNotices(account.email) };
      } catch (error) {
        if (!(error instanceof GmailAuthRequiredError)) {
          throw error;
        }
        await storage().set(ACCOUNT_KEY, { ...account, needsReconnect: true }, 'local');
        return { kind: 'reauth' };
      }
    },
  };
}
