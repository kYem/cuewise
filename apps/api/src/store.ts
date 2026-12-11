import type {
  PairingCommitment,
  PairingNonceB64,
  PairingPublicKeyB64,
  PeerWrappedEnvelope,
} from '@cuewise/crypto';
import type {
  AppliedRecord,
  KeyEnvelopeExport,
  KeyEnvelopeRecord,
  PushRecord,
  PushResponse,
  SyncRecord,
  SyncSession,
} from '@cuewise/shared';
import type { RawSessionToken, SessionId, SessionTokenHash } from './crypto-utils';

export type {
  AppliedRecord,
  KeyEnvelopeExport,
  KeyEnvelopeRecord,
  PushRecord,
  PushResponse,
  SyncRecord,
  SyncSession,
};

/** The wire type leaves `seq` optional for older servers; this server always knows it. */
export interface ServerPushResponse extends PushResponse {
  applied: Required<AppliedRecord>[];
}

export interface Identity {
  provider: 'google' | 'apple' | 'dev';
  providerSub: string;
  email?: string;
}

export interface Session {
  userId: string;
  tokenHash: SessionTokenHash;
}

export interface SignInCodePayload {
  provider: 'apple' | 'google';
  providerSub: string;
  email?: string;
}

/** Parked between a provider's redirect and /claim: the claimer gets it, not the link's minter. */
export interface ParkedGrant {
  grant: SealedGrant;
  codeChallenge: string;
}

/** A parked code's stored hash; branded so the raw code the client holds cannot stand in for it. */
export type ParkedCodeHash = string & { readonly __brand: 'ParkedCodeHash' };

export interface ExpiredParkedGrant {
  codeHash: ParkedCodeHash;
  expiresAt: number;
  grant: SealedGrant;
}

/** Access and refresh tokens as stored (AES-GCM under PROVIDER_TOKEN_KEY), plus the workspace. */
export interface SealedGrant {
  ciphertext: string;
  iv: string;
  refreshCiphertext: string | null;
  refreshIv: string | null;
  workspace: string | null;
  // SHA-256 of the access token's plaintext: a stable name for the token itself, which the
  // ciphertext is not (every seal carries a fresh iv).
  tokenFingerprint: string;
}

/** The tokens a (re)connect displaced: enough to revoke the grant, whichever token ends it. */
export type ReplacedGrant = Pick<
  SealedGrant,
  'ciphertext' | 'iv' | 'refreshCiphertext' | 'refreshIv' | 'tokenFingerprint'
>;

/** A stored token named by its fingerprint, which is what every compare-and-set keys on. */
export interface FingerprintedToken {
  readonly tokenFingerprint: string;
}

/** The stamp a renewal claim was taken at; branded so a timeout or Date.now() cannot release it. */
export type RenewalClaim = number & { readonly __brand: 'RenewalClaim' };

/** What a renewal may write: the tokens, never the workspace or the chosen table. */
export type SealedTokens = Pick<
  SealedGrant,
  'ciphertext' | 'iv' | 'refreshCiphertext' | 'refreshIv' | 'tokenFingerprint'
>;

// Device-to-device pairing (ENG-50): a short-lived relay row so a new device can join an
// account by approving from one already signed in, without typing a code by hand.
export const PAIRING_TTL_MS = 10 * 60 * 1000;

export interface PendingPairing {
  id: string;
  deviceName: string;
  requesterCommitment: PairingCommitment;
  // Null until the requester reveals, which the server refuses before the approver has committed.
  requesterPublicKey: PairingPublicKeyB64 | null;
  requesterNonce: PairingNonceB64 | null;
  createdAt: number;
}

export interface PairingForRequester {
  id: string;
  approverPublicKey: PairingPublicKeyB64 | null;
  envelope: PeerWrappedEnvelope | null;
  expiresAt: number;
}

/** Thrown by `applyChanges` when a push would take the user past their per-user record cap. */
export class StorageQuotaExceededError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'StorageQuotaExceededError';
  }
}

export interface ProviderConnection extends SealedGrant {
  provider: string;
  dataSourceId: string | null;
  // The table's name as the picker showed it; null when none was sent, or picked before 0011.
  dataSourceName: string | null;
  // The property completion is written to, chosen with the table and opaque to the store. Null
  // exactly while no table is picked.
  completionProperty: string | null;
}

export interface SyncStore {
  findOrCreateUser(identity: Identity): Promise<string>;
  // The provider-verified email for the account-details UI; null when none was ever verified
  // (or the user row no longer exists — a deleted account racing a live session).
  getUserEmail(userId: string): Promise<string | null>;
  createSession(userId: string, deviceName: string): Promise<RawSessionToken>;
  lookupSession(rawToken: RawSessionToken): Promise<Session | null>;
  revokeSession(rawToken: RawSessionToken): Promise<void>;
  // Per-device management (ENG-95). Every one is scoped to userId, so a session belonging to
  // another account is indistinguishable from one that does not exist.
  listSessions(userId: string, currentTokenHash: SessionTokenHash): Promise<SyncSession[]>;
  // false when no row with that id belongs to this user; expiry is not checked, since listSessions
  // never hands out an expired id. Branded id, so a SessionTokenHash can't land in this slot.
  revokeSessionById(userId: string, id: SessionId): Promise<boolean>;
  renameSession(userId: string, id: SessionId, deviceName: string): Promise<boolean>;
  revokeOtherSessions(userId: string, currentTokenHash: SessionTokenHash): Promise<number>;
  mintAuthCode(payload: SignInCodePayload, codeChallenge: string): Promise<string>;
  purgeExpiredSignInCodes(now: number): Promise<number>;
  consumeAuthCode(
    rawCode: string
  ): Promise<{ payload: SignInCodePayload; codeChallenge: string } | null>;
  // Unlike a sign-in code, never swept on expiry: the grant stays live upstream until revoked.
  parkProviderGrant(provider: string, grant: SealedGrant, codeChallenge: string): Promise<string>;
  consumeParkedGrant(provider: string, rawCode: string): Promise<ParkedGrant | null>;
  // Never-attempted rows first, then the longest-untried, so rows that keep failing cannot hold up
  // the ones behind them; a row marked at `now` is excluded, so one sweep never sees it twice.
  listExpiredParkedGrants(
    provider: string,
    now: number,
    limit: number
  ): Promise<ExpiredParkedGrant[]>;
  markParkedGrantAttempted(codeHash: ParkedCodeHash, now: number): Promise<void>;
  deleteParkedGrant(codeHash: ParkedCodeHash): Promise<void>;
  // A row whose `baseSeq` is stale is refused and answered under `conflicts` as the current row;
  // the rest land under `applied`. Throws StorageQuotaExceededError past the per-user record cap.
  applyChanges(userId: string, changes: PushRecord[]): Promise<ServerPushResponse>;
  // At most MAX_CHANGES_PAGE_SIZE records; a full page means pull again from `cursor`. A final
  // page's cursor is raised to `floor`, since no row lies between, so the next pull is not refused.
  listChanges(
    userId: string,
    since: number,
    floor?: number
  ): Promise<{ records: SyncRecord[]; cursor: number }>;
  // Without the envelopes an export is undecryptable even by a user holding their recovery code.
  exportUser(userId: string): Promise<{ records: SyncRecord[]; keyEnvelopes: KeyEnvelopeExport[] }>;
  // Returns the provider grants it removed: whoever calls it owes each provider their revocation.
  deleteUser(userId: string): Promise<ProviderConnection[]>;
  // Deletes tombstones older than retentionMs (a maintenance sweep across all users); returns the count.
  purgeTombstones(retentionMs: number): Promise<number>;
  // The cursor bounds GET /changes enforces (0 for an unknown user): below `purgedSeq` may have
  // missed a purged delete; above `lastSeq` was issued before a restore rolled the database back.
  getSeqBounds(userId: string): Promise<{ lastSeq: number; purgedSeq: number }>;
  // E2E key envelopes: opaque client-wrapped blobs the server can never read.
  getKeyEnvelope(userId: string, kind: string): Promise<KeyEnvelopeRecord | null>;
  putKeyEnvelope(userId: string, kind: string, envelope: string): Promise<void>;
  // Create-only: inserts iff no (userId, kind) row exists yet. Returns false (no-op) when one
  // already does — the caller maps that to a 409, closing the "two devices both generate a key" race.
  putKeyEnvelopeIfAbsent(userId: string, kind: string, envelope: string): Promise<boolean>;
  // The only credential the server decrypts itself: a provider token is useless to us wrapped
  // in a client-only key. No whole-row writer, so a renewal and a selection cannot clobber.
  getProviderConnection(userId: string, provider: string): Promise<ProviderConnection | null>;
  // Deletes and returns the row in one batch, so a disconnect revokes exactly the token it
  // removed and cannot leave a token nobody holds live at the provider. Forgets a refusal in the
  // same batch.
  takeProviderConnection(userId: string, provider: string): Promise<ProviderConnection | null>;
  // Drops the row only while it still holds that token (a renewal race's loser must not delete the
  // winner's grant), recording the refusal in the same batch until a reconnect or disconnect.
  refuseProviderConnection(
    userId: string,
    provider: string,
    used: FingerprintedToken
  ): Promise<boolean>;
  isProviderRefused(userId: string, provider: string): Promise<boolean>;
  // One renewal per grant at a time, keyed on the token the caller opened: a provider that rotates
  // refresh tokens answers a second refresh with the same one invalid_grant.
  claimProviderRenewal(
    userId: string,
    provider: string,
    used: FingerprintedToken,
    staleAfterMs: number
  ): Promise<RenewalClaim | null>;
  // Keyed on the stamp, so a crashed renewal's late release cannot free the claim that took over.
  releaseProviderRenewal(userId: string, provider: string, claim: RenewalClaim): Promise<void>;
  // A (re)connect: replaces the grant but keeps a table chosen on the same workspace, in SQL, so no
  // read-then-write window can revert a selection that lands in between. Answers the tokens it
  // displaced, read in the same transaction: re-authorising does not end the previous grant.
  putProviderGrant(
    userId: string,
    provider: string,
    grant: SealedGrant
  ): Promise<ReplacedGrant | null>;
  // Writes only while the row still holds the token the renewal started from, and releases the
  // claim with it. Writes the refresh pair as given. False on no match.
  updateProviderTokens(
    userId: string,
    provider: string,
    tokens: SealedTokens,
    used: FingerprintedToken
  ): Promise<boolean>;
  // The table and the property completion is written to are one choice, stored together.
  setProviderSelection(
    userId: string,
    provider: string,
    selection: { dataSourceId: string; dataSourceName: string | null; completionProperty: string }
  ): Promise<boolean>;
  // Returns null only when the token row was physically deleted mid-request (concurrent account
  // deletion); revocation leaves the row and is already caught upstream by lookupSession.
  bumpRateWindow(
    tokenHash: SessionTokenHash,
    windowMs: number
  ): Promise<{ count: number; resetInMs: number } | null>;
  // Session identity rides the caller's tokenHash; the store resolves it to the tokens.id
  // handle internally, so a route never sees or stores a bare session id for pairing.
  createPairing(
    userId: string,
    requesterTokenHash: SessionTokenHash,
    commitment: PairingCommitment,
    now: number
  ): Promise<{ id: string; expiresAt: number }>;
  // null covers both an unknown id and an expired row — the caller can't distinguish, by design.
  getPairingForRequester(
    userId: string,
    id: string,
    now: number
  ): Promise<PairingForRequester | null>;
  listPendingPairings(
    userId: string,
    excludeTokenHash: SessionTokenHash,
    now: number
  ): Promise<PendingPairing[]>;
  commitPairing(
    userId: string,
    id: string,
    approverTokenHash: SessionTokenHash,
    publicKey: PairingPublicKeyB64,
    now: number
  ): Promise<'committed' | 'conflict' | 'not_found'>;
  // Only the requester session that created the row may reveal, refused until the approver has
  // committed. 'conflict' also covers a wrong-session caller (same ambiguity as commitPairing).
  revealPairing(
    userId: string,
    id: string,
    requesterTokenHash: SessionTokenHash,
    publicKey: PairingPublicKeyB64,
    nonce: PairingNonceB64,
    now: number
  ): Promise<'revealed' | 'conflict' | 'not_found'>;
  putPairingEnvelope(
    userId: string,
    id: string,
    approverTokenHash: SessionTokenHash,
    envelope: PeerWrappedEnvelope,
    now: number
  ): Promise<'stored' | 'conflict' | 'not_found'>;
  deletePairing(userId: string, id: string): Promise<boolean>;
  purgeExpiredPairings(now: number): Promise<number>;
}
