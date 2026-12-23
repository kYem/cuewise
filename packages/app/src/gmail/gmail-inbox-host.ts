import {
  getStorage,
  type InboxFeed,
  type InboxNotice,
  type KeyValueStore,
  logger,
  NO_SUBJECT,
} from '@cuewise/shared';
import { getCalendarState } from '@cuewise/storage';
import { z } from 'zod/mini';
import { resetInboxWatch } from '../inbox/inbox-watcher';
import { type GmailAuth, GmailAuthRequiredError, GmailConsentDeclinedError } from './gmail-auth';

const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const REQUEST_TIMEOUT_MS = 15_000;
const PAGE_SIZE = 20;
const ACCOUNT_KEY = 'gmailInbox';
const CACHE_KEY = 'gmailInboxCache';

/** `offline`: Google couldn't be reached; `failed`: Google answered and refused. */
export type GmailConnectResult = 'connected' | 'declined' | 'offline' | 'failed';
const RATE_LIMITED = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'RESOURCE_EXHAUSTED']);

export interface GmailAccount {
  email: string;
  /** Google stopped issuing tokens; checks are paused until the user reconnects. */
  needsReconnect: boolean;
}

/** The user's Gmail, read from this device with the read-only metadata scope. */
export interface GmailInboxHost {
  account(): Promise<GmailAccount | null>;
  /** Call straight from the click: it may open a browser permission prompt first. */
  connect(onApproved?: () => void): Promise<GmailConnectResult>;
  disconnect(): Promise<void>;
  /** Newest unread inbox mail; `reauth` only once, then not-connected until reconnected. */
  listUnread(): Promise<InboxFeed>;
  /** Present when a connect waits on a browser the user may abandon. */
  cancel?(): void;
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
const errorSchema = z.looseObject({
  error: z.optional(
    z.looseObject({
      status: z.optional(z.string()),
      errors: z.optional(z.array(z.looseObject({ reason: z.optional(z.string()) }))),
    })
  ),
});

async function errorReason(response: Response): Promise<string> {
  const parsed = errorSchema.safeParse(await response.json().catch(() => null));
  const error = parsed.success ? parsed.data.error : undefined;
  return error?.errors?.[0]?.reason ?? error?.status ?? 'unknown';
}

function isNetworkFault(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof DOMException &&
      (error.name === 'AbortError' || error.name === 'TimeoutError'))
  );
}

/** Whether the Chrome profile's Gmail grant is in use, so a Calendar disconnect must leave it. */
export async function isGmailConnected(storage: KeyValueStore = getStorage()): Promise<boolean> {
  const account = await storage.get<GmailAccount>(ACCOUNT_KEY, 'local');
  return account !== null && !account.needsReconnect;
}

/** `"Maya Chen" <maya@example.com>` → `Maya Chen`; a bare address stays as it is. */
export function senderName(from: string): string {
  const trimmed = from.trim();
  const open = trimmed.lastIndexOf('<');
  if (open > 0 && trimmed.endsWith('>')) {
    const name = trimmed.slice(0, open).trim().replace(/^"/, '').replace(/"$/, '').trim();
    if (name) {
      return name;
    }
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
    subject: header(message, 'subject')?.trim() || NO_SUBJECT,
    receivedAt: Number.isFinite(receivedAt) ? receivedAt : 0,
    url: threadUrl(email, message.threadId),
    to: email,
  };
}

export interface GmailInboxHostDeps {
  auth: GmailAuth;
  fetchFn?: typeof fetch;
  storage?: KeyValueStore;
  /** Calendar shares the Google grant, so revoking it would disconnect Calendar too. */
  grantShared?: () => Promise<boolean>;
}

export function createGmailInboxHost(deps: GmailInboxHostDeps): GmailInboxHost {
  const fetchFn = deps.fetchFn ?? fetch.bind(globalThis);
  const storage = () => deps.storage ?? getStorage();
  const readAccount = () => storage().get<GmailAccount>(ACCOUNT_KEY, 'local');
  const grantShared =
    deps.grantShared ?? (async () => (await getCalendarState())?.connected === true);

  /** GET with a cached token, retrying once with a fresh one after a 401; `null` for a 404. */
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
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      const reason = await errorReason(response);
      if (response.status === 403 && !RATE_LIMITED.has(reason)) {
        throw new GmailAuthRequiredError(`Gmail refused access: ${reason}`);
      }
      logger.warn('Gmail API request failed', { status: response.status, reason });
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
        notices.push({ ...known, to: email });
        continue;
      }
      const body = await get(
        `${GMAIL_API}/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`
      );
      // Deleted between the list and this read.
      if (body !== null) {
        notices.push(toNotice(email, messageSchema.parse(body)));
      }
    }
    // Only what Gmail still lists, so the cache never outgrows one page.
    await storage().set(CACHE_KEY, Object.fromEntries(notices.map((n) => [n.id, n])), 'local');
    return notices.sort((a, b) => b.receivedAt - a.receivedAt);
  }

  async function revoke(token: string): Promise<void> {
    try {
      const response = await fetchFn(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        logger.warn('Google refused to revoke the Gmail token', { status: response.status });
      }
    } catch (error) {
      logger.warn('Could not revoke the Gmail token', { error });
    }
  }

  const cancel = deps.auth.cancel?.bind(deps.auth);
  return {
    account: readAccount,
    ...(cancel === undefined ? {} : { cancel }),

    async connect(onApproved) {
      try {
        if (!(await deps.auth.requestAccess())) {
          return 'declined';
        }
        await deps.auth.token(true, onApproved);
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
        return isNetworkFault(error) ? 'offline' : 'failed';
      }
    },

    async disconnect() {
      const token = await deps.auth.token(false).catch((error: unknown) => {
        if (!(error instanceof GmailAuthRequiredError)) {
          logger.warn('Could not read the Gmail token to revoke it', { error });
        }
        return null;
      });
      if (token !== null) {
        await deps.auth.forget(token);
        if (!(await grantShared())) {
          await revoke(token);
        }
      }
      await deps.auth.clear?.();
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
        return {
          kind: 'emails',
          emails: await fetchNotices(account.email),
          address: account.email,
        };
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
