import type {
  PairingCommitment,
  PairingNonceB64,
  PairingPublicKeyB64,
  PeerWrappedEnvelope,
} from '@cuewise/crypto';
import {
  type KeyValueStore,
  logger,
  type NotionConnection,
  type NotionItems,
  type NotionTables,
  type ResendNotices,
  type ResendThreadAct,
} from '@cuewise/shared';
import { ApiError } from './api-error';
import { SessionManager } from './session-manager';
import type {
  ExchangeTokenRequest,
  KeyEnvelopeExport,
  KeyEnvelopeRecord,
  PairingCreated,
  PairingForRequester,
  PendingPairing,
  PushRecord,
  PushResponse,
  SyncRecord,
  SyncSession,
} from './types';

const MAX_RETRIES = 3;

export interface ApiClientOptions {
  baseUrl: string;
  getToken: () => Promise<string | null>;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function json(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function isNotFound(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}

/** A missing Notion grant is a state the settings UI branches on, never an error. */
function isProviderNotConnected(err: unknown): boolean {
  return err instanceof ApiError && err.code === 'provider_not_connected';
}

/** Answers null for the one failure the caller treats as a state; anything else still throws. */
async function nullOn<T>(
  isExpected: (err: unknown) => boolean,
  call: () => Promise<T>
): Promise<T | null> {
  try {
    return await call();
  } catch (err) {
    if (isExpected(err)) {
      return null;
    }
    throw err;
  }
}

// Reads `seq` off whatever the reply held: a null or primitive entry must answer invalid_response,
// not throw a TypeError the engine would then blame on this device.
function namesSeq(record: unknown): boolean {
  if (record === null || typeof record !== 'object') {
    return false;
  }
  return typeof (record as { seq?: unknown }).seq === 'number';
}

export class ApiClient {
  private readonly opts: ApiClientOptions;
  private readonly fetchFn: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private warnedLegacyPush = false;

  constructor(opts: ApiClientOptions) {
    this.opts = opts;
    // Bind to the global scope: calling the bare `fetch` reference as `this.fetchFn(...)` sets its
    // receiver to this ApiClient, which a WorkerGlobalScope (the extension service worker) rejects
    // with "Illegal invocation". A caller-supplied fetchFn is used as-is.
    this.fetchFn = opts.fetchFn ?? fetch.bind(globalThis);
    this.sleep = opts.sleep ?? defaultSleep;
  }

  // A codeVerifier marks the credential as a one-time server-burned bounce code (apple, or
  // google via the macOS deep-link flow); retrying after a lost response or a post-burn 5xx
  // would replay it. Id-token/dev exchanges are idempotent and keep retrying.
  async exchangeToken(req: ExchangeTokenRequest): Promise<{ token: string }> {
    const res = await this.request('/v1/auth/token', json('POST', req), {
      auth: false,
      retry: !('codeVerifier' in req),
    });
    return this.parseSuccessBody<{ token: string }>(res);
  }

  /** `fullListing` marks a later page of a pull that began at 0, which the purge watermark allows. */
  async getChanges(
    since: number,
    { fullListing = false }: { fullListing?: boolean } = {}
  ): Promise<{ records: SyncRecord[]; cursor: number }> {
    const listing = fullListing ? '&listing=full' : '';
    const res = await this.request(
      `/v1/changes?since=${since}${listing}`,
      { method: 'GET' },
      { auth: true }
    );
    return this.parseSuccessBody<{ records: SyncRecord[]; cursor: number }>(res);
  }

  async pushChanges(records: PushRecord[]): Promise<PushResponse> {
    const res = await this.request('/v1/changes', json('POST', { records }), { auth: true });
    const body = await this.parseSuccessBody<Partial<PushResponse> | null>(res);
    // Anything but a push reply must be refused here: treated as a legacy reply, it would ack
    // records that never reached the server.
    if (body === null || typeof body !== 'object' || typeof body.cursor !== 'number') {
      throw new ApiError('invalid_response', res.status, {
        detail: 'push reply carried no numeric cursor',
      });
    }
    if (Array.isArray(body.applied) && Array.isArray(body.conflicts)) {
      // Presence, not validity: a seq that is a number but not a seq degrades in the ledger, while
      // a missing one would stop the base advancing. Only a bare-cursor reply may leave one out.
      if (!body.applied.every(namesSeq) || !body.conflicts.every(namesSeq)) {
        throw new ApiError('invalid_response', res.status, {
          detail: 'push reply named a record with no seq',
        });
      }
      return { cursor: body.cursor, applied: body.applied, conflicts: body.conflicts };
    }
    // Half a reply is neither shape; a pre-compare-and-set server answers a bare cursor, meaning
    // everything landed with no seqs to report.
    if (body.applied !== undefined || body.conflicts !== undefined) {
      throw new ApiError('invalid_response', res.status, {
        detail: 'push reply did not carry both applied and conflicts arrays',
      });
    }
    if (!this.warnedLegacyPush) {
      this.warnedLegacyPush = true;
      logger.warn('Sync server predates compare-and-set; pushes are unconditional');
    }
    return {
      cursor: body.cursor,
      applied: records.map((r) => ({ collection: r.collection, entityId: r.entityId })),
      conflicts: [],
    };
  }

  async logout(): Promise<void> {
    await this.request('/v1/auth/logout', { method: 'POST' }, { auth: true });
  }

  /** Account details for the sync-settings UI; email is null when the provider never verified one. */
  async getAccount(): Promise<{ userId: string; email: string | null }> {
    const res = await this.request('/v1/account', { method: 'GET' }, { auth: true });
    return this.parseSuccessBody<{ userId: string; email: string | null }>(res);
  }

  async exportData(): Promise<{ records: SyncRecord[]; keyEnvelopes: KeyEnvelopeExport[] }> {
    const res = await this.request('/v1/export', { method: 'GET' }, { auth: true });
    return this.parseSuccessBody<{ records: SyncRecord[]; keyEnvelopes: KeyEnvelopeExport[] }>(res);
  }

  // Never retried: a retry would resend the token the delete just revoked.
  async deleteAccount(): Promise<void> {
    await this.request('/v1/account', { method: 'DELETE' }, { auth: true, retry: false });
  }

  // Per-device management (ENG-95). `id` is the server's opaque row handle, never a credential.
  async listSessions(): Promise<SyncSession[]> {
    const res = await this.request('/v1/sessions', { method: 'GET' }, { auth: true });
    return (await this.parseSuccessBody<{ sessions: SyncSession[] }>(res)).sessions;
  }

  async revokeSession(id: string): Promise<void> {
    await this.request(
      `/v1/sessions/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      { auth: true }
    );
  }

  async renameSession(id: string, deviceName: string): Promise<void> {
    await this.request(`/v1/sessions/${encodeURIComponent(id)}`, json('PATCH', { deviceName }), {
      auth: true,
    });
  }

  async revokeOtherSessions(): Promise<number> {
    const res = await this.request(
      '/v1/sessions/revoke-others',
      { method: 'POST' },
      { auth: true }
    );
    return (await this.parseSuccessBody<{ revoked: number }>(res)).revoked;
  }

  // 404 means "signed in but keys never initialized" — a valid state, not an error.
  async getRecoveryEnvelope(): Promise<KeyEnvelopeRecord | null> {
    return nullOn(isNotFound, async () => {
      const res = await this.request('/v1/keys/recovery', { method: 'GET' }, { auth: true });
      return await this.parseSuccessBody<KeyEnvelopeRecord>(res);
    });
  }

  // ifAbsent maps to a create-only PUT (server 409s `key_envelope_exists` if a blob exists) —
  // closes the "two devices both generate a key" race on first enable.
  async putRecoveryEnvelope(envelope: string, opts?: { ifAbsent?: boolean }): Promise<void> {
    const body: { envelope: string; ifAbsent?: boolean } = { envelope };
    if (opts?.ifAbsent === true) {
      body.ifAbsent = true;
    }
    await this.request('/v1/keys/recovery', json('PUT', body), { auth: true });
  }

  // Device pairing (ENG-50): a requester creates the row with only a commitment to its key, an
  // approver commits its own, and the requester then reveals. `id` is the server's row handle.
  async createPairing(commitment: PairingCommitment): Promise<PairingCreated> {
    const res = await this.request('/v1/pairings', json('POST', { commitment }), { auth: true });
    return this.parseSuccessBody<PairingCreated>(res);
  }

  async listPairings(): Promise<PendingPairing[]> {
    const res = await this.request('/v1/pairings', { method: 'GET' }, { auth: true });
    return (await this.parseSuccessBody<{ pairings: PendingPairing[] }>(res)).pairings;
  }

  // 404 means expired/denied — a poll state the requester loops on, not an error.
  async getPairing(id: string): Promise<PairingForRequester | null> {
    return nullOn(isNotFound, async () => {
      const res = await this.request(
        `/v1/pairings/${encodeURIComponent(id)}`,
        { method: 'GET' },
        { auth: true }
      );
      return await this.parseSuccessBody<PairingForRequester>(res);
    });
  }

  async commitPairing(id: string, publicKey: PairingPublicKeyB64): Promise<void> {
    await this.request(
      `/v1/pairings/${encodeURIComponent(id)}/commit`,
      json('POST', { publicKey }),
      { auth: true }
    );
  }

  // 409 `pairing_conflict` before an approver has committed, or once a reveal is already stored.
  async revealPairing(
    id: string,
    publicKey: PairingPublicKeyB64,
    nonce: PairingNonceB64
  ): Promise<void> {
    await this.request(
      `/v1/pairings/${encodeURIComponent(id)}/reveal`,
      json('PUT', { publicKey, nonce }),
      { auth: true }
    );
  }

  async putPairingEnvelope(id: string, envelope: PeerWrappedEnvelope): Promise<void> {
    await this.request(
      `/v1/pairings/${encodeURIComponent(id)}/envelope`,
      json('PUT', { envelope }),
      { auth: true }
    );
  }

  // 404 means the row is already gone — denying a vanished pairing is done, not an error.
  async deletePairing(id: string): Promise<void> {
    await nullOn(isNotFound, () =>
      this.request(`/v1/pairings/${encodeURIComponent(id)}`, { method: 'DELETE' }, { auth: true })
    );
  }

  async getNotionConnection(): Promise<NotionConnection | null> {
    return nullOn(isProviderNotConnected, async () => {
      const res = await this.request('/v1/integrations/notion', { method: 'GET' }, { auth: true });
      return await this.parseSuccessBody<NotionConnection>(res);
    });
  }

  /** Answers a provider's consent URL. */
  async startIntegration(
    provider: string,
    returnUri: string,
    codeChallenge: string
  ): Promise<string> {
    const query = new URLSearchParams({ return_uri: returnUri, code_challenge: codeChallenge });
    const res = await this.request(
      `/v1/integrations/${provider}/start?${query}`,
      { method: 'GET' },
      { auth: true }
    );
    return (await this.parseSuccessBody<{ authorizeUrl: string }>(res)).authorizeUrl;
  }

  // Never retried: the server burns the code on first read, so a retry would replay a spent one.
  async claimIntegration(provider: string, code: string, codeVerifier: string): Promise<void> {
    await this.request(`/v1/integrations/${provider}/claim`, json('POST', { code, codeVerifier }), {
      auth: true,
      retry: false,
    });
  }

  /** Disconnecting a provider that is not connected is done, not an error. */
  async disconnectIntegration(provider: string): Promise<void> {
    await nullOn(isProviderNotConnected, () =>
      this.request(`/v1/integrations/${provider}`, { method: 'DELETE' }, { auth: true })
    );
  }

  startNotion(returnUri: string, codeChallenge: string): Promise<string> {
    return this.startIntegration('notion', returnUri, codeChallenge);
  }

  claimNotion(code: string, codeVerifier: string): Promise<void> {
    return this.claimIntegration('notion', code, codeVerifier);
  }

  async listNotionTables(): Promise<NotionTables> {
    const res = await this.request(
      '/v1/integrations/notion/tables',
      { method: 'GET' },
      { auth: true }
    );
    return this.parseSuccessBody<NotionTables>(res);
  }

  async selectNotionTable(dataSourceId: string, name: string): Promise<void> {
    await this.request('/v1/integrations/notion/selection', json('PUT', { dataSourceId, name }), {
      auth: true,
    });
  }

  async listNotionItems(): Promise<NotionItems> {
    const res = await this.request(
      '/v1/integrations/notion/items',
      { method: 'GET' },
      { auth: true }
    );
    return this.parseSuccessBody<NotionItems>(res);
  }

  async setNotionItemDone(pageId: string, done: boolean): Promise<void> {
    await this.request(
      `/v1/integrations/notion/items/${encodeURIComponent(pageId)}`,
      json('PATCH', { done }),
      { auth: true }
    );
  }

  disconnectNotion(): Promise<void> {
    return this.disconnectIntegration('notion');
  }

  /** Null when Resend is not connected; throws `provider_reauth_required` until a grant Resend refused is reconnected or disconnected, and `invalid_response` for a feed with no emails list. */
  async listResendEmails(): Promise<ResendNotices | null> {
    // Polled in the background by every install: signed out, the API could only answer 401.
    if ((await this.opts.getToken()) === null) {
      return null;
    }
    return nullOn(isProviderNotConnected, async () => {
      const res = await this.request(
        '/v1/integrations/resend/emails',
        { method: 'GET' },
        { auth: true }
      );
      const feed = await this.parseSuccessBody<Partial<ResendNotices> | null>(res);
      if (!Array.isArray(feed?.emails)) {
        throw new ApiError('invalid_response', res.status, {
          detail: 'resend feed carried no emails list',
        });
      }
      return {
        emails: feed.emails,
        inboxes: Array.isArray(feed.inboxes) ? feed.inboxes : [],
        moreInboxes: feed.moreInboxes === true,
      };
    });
  }

  async actOnResendThread(request: ResendThreadAct): Promise<void> {
    await this.request('/v1/integrations/resend/threads/act', json('POST', request), {
      auth: true,
    });
  }

  private async request(
    path: string,
    init: RequestInit,
    opts: { auth: boolean; retry?: boolean }
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    if (opts.auth) {
      const token = await this.opts.getToken();
      if (token !== null) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }
    let lastError: ApiError | null = null;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const res = await this.fetchFn(`${this.opts.baseUrl}${path}`, { ...init, headers });
        if (res.ok) {
          return res;
        }
        lastError = await ApiError.fromResponse(res);
      } catch (cause) {
        // Offline/DNS rejects have no Response; fold into the retryable path, keeping the original
        // error as `cause` so a programming bug (e.g. a bad-URL TypeError) stays debuggable.
        lastError = new ApiError('network_error', 0, {
          detail: cause instanceof Error ? cause.message : undefined,
          cause,
        });
      }
      if (opts.retry === false || !lastError.retryable || attempt === MAX_RETRIES) {
        throw lastError;
      }
      const delayMs =
        lastError.retryAfter !== undefined ? lastError.retryAfter * 1000 : 2 ** attempt * 500;
      await this.sleep(delayMs);
    }
    throw lastError ?? new ApiError('internal', 0);
  }

  /** Centralizes success-body JSON parsing so a malformed 2xx body fails predictably. */
  private async parseSuccessBody<T>(res: Response): Promise<T> {
    try {
      return (await res.json()) as T;
    } catch {
      throw new ApiError('invalid_response', res.status);
    }
  }
}

/** A client riding the session the sync engine keeps in `keyStore`; it never clears that session. */
export function createSessionApiClient(opts: {
  baseUrl: string;
  keyStore: KeyValueStore;
  fetchFn?: typeof fetch;
}): ApiClient {
  const session = new SessionManager(opts.keyStore);
  return new ApiClient({
    baseUrl: opts.baseUrl,
    getToken: () => session.getToken(),
    fetchFn: opts.fetchFn,
  });
}
