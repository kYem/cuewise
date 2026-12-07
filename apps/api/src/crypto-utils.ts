import { logger } from '@cuewise/shared';
import type { Env } from './env';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(value: string): string {
  return atob(value.replace(/-/g, '+').replace(/_/g, '/'));
}

/** UTF-8 safe string variant: charCodeAt-based encoding silently truncates code points > 255. */
export function base64UrlEncodeString(value: string): string {
  return base64UrlEncode(encoder.encode(value));
}

// The buffer parameter is explicit because WebCrypto's BufferSource rejects ArrayBufferLike,
// which is what a bare `Uint8Array` return annotation widens to.
function base64UrlDecodeBytes(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(base64UrlDecode(value), (ch) => ch.charCodeAt(0));
}

export function base64UrlDecodeString(value: string): string {
  return decoder.decode(base64UrlDecodeBytes(value));
}

export function randomToken(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Branded so the compiler keeps the raw session token (returned once) and its stored SHA-256
// apart: passing a hash where a raw token belongs (or vice versa) is then a compile error.
export type RawSessionToken = string & { readonly __brand: 'RawSessionToken' };
export type SessionTokenHash = string & { readonly __brand: 'SessionTokenHash' };

// The public row handle that rides in /v1/sessions/:id. Branded for the opposite reason to the two
// above: it is NOT a credential, and the whole point of the column is that the auth lookup key
// never reaches a URL — so a SessionTokenHash must not be assignable where this belongs.
export type SessionId = string & { readonly __brand: 'SessionId' };

export function randomSessionToken(): RawSessionToken {
  return randomToken() as RawSessionToken;
}

export function randomSessionId(): SessionId {
  return randomToken() as SessionId;
}

/** Blesses an untrusted path param, mirroring bearerToken's treatment of a header. */
export function sessionIdFromParam(value: string): SessionId {
  return value as SessionId;
}

export async function hashSessionToken(raw: RawSessionToken): Promise<SessionTokenHash> {
  return (await sha256Hex(raw)) as SessionTokenHash;
}

/** The one blessed cast of untrusted input: parses `Authorization: Bearer <token>`, or null if absent/empty/malformed. */
export function bearerToken(header: string | undefined): RawSessionToken | null {
  if (header === undefined || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length);
  // An empty or whitespace-only token is not a credential — reject rather than hash-and-miss.
  if (token.trim() === '') {
    return null;
  }
  return token as RawSessionToken;
}

export async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return base64UrlEncode(new Uint8Array(digest));
}

// Each secret is effectively constant per isolate, so one slot per key kind avoids re-importing
// it on every call. A rejection is never cached: a transient failure must not poison the slot.
function cachedImport(
  importKey: (raw: string) => Promise<CryptoKey>
): (raw: string) => Promise<CryptoKey> {
  let cached: { raw: string; key: Promise<CryptoKey> } | null = null;
  return (raw) => {
    if (cached !== null && cached.raw === raw) {
      return cached.key;
    }
    const entry = { raw, key: importKey(raw) };
    cached = entry;
    // Only cleared if a newer entry hasn't already replaced it.
    entry.key.catch(() => {
      if (cached === entry) {
        cached = null;
      }
    });
    return entry.key;
  };
}

const importHmacKey = cachedImport((key) =>
  crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
);

/** Signs `payload` so `verifyState` can detect any tampering with the body or signature. */
export async function signState(payload: object, key: string): Promise<string> {
  const body = base64UrlEncodeString(JSON.stringify(payload));
  const cryptoKey = await importHmacKey(key);
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(body));
  return `${body}.${base64UrlEncode(new Uint8Array(signature))}`;
}

/** HMAC-SHA256 of `message` as base64url: 43 characters, so it also serves as a PKCE verifier. */
export async function hmacBase64Url(message: string, key: string): Promise<string> {
  const cryptoKey = await importHmacKey(key);
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return base64UrlEncode(new Uint8Array(signature));
}

/** Discriminates why verification failed so callers can tell a server fault from a bad client. */
export type VerifyStateResult =
  | { ok: true; payload: unknown }
  | { ok: false; reason: 'unsigned' | 'bad_signature' | 'undecodable' | 'key_unavailable' };

/** Verifies a `signState` output; never throws. The HMAC compare is constant-time on workerd
 *  (BoringSSL CRYPTO_memcmp), a runtime property — not a WebCrypto-spec guarantee off-workerd. */
export async function verifyState(state: string, key: string): Promise<VerifyStateResult> {
  const separator = state.lastIndexOf('.');
  if (separator === -1) {
    // Our own /start always emits a signed state; an unsigned one is necessarily forged.
    logger.warn('verifyState: state is not signed');
    return { ok: false, reason: 'unsigned' };
  }
  const body = state.slice(0, separator);
  const signature = state.slice(separator + 1);
  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await importHmacKey(key);
  } catch (err) {
    // A key-import failure is a server misconfiguration (bad key material, crypto fault),
    // not attacker input — must be loud, not folded into the decode-failure warn below.
    logger.error('verifyState: HMAC key import failed', err);
    return { ok: false, reason: 'key_unavailable' };
  }
  try {
    const signatureBytes = base64UrlDecodeBytes(signature);
    const valid = await crypto.subtle.verify(
      'HMAC',
      cryptoKey,
      signatureBytes,
      encoder.encode(body)
    );
    if (!valid) {
      // A forged/tampered state is the exact attack this HMAC exists to stop; it must be visible.
      logger.warn('verifyState: HMAC signature verification failed');
      return { ok: false, reason: 'bad_signature' };
    }
    return { ok: true, payload: JSON.parse(base64UrlDecodeString(body)) };
  } catch {
    // A state we issued always decodes cleanly; anything that throws here wasn't ours.
    logger.warn('verifyState: state could not be decoded');
    return { ok: false, reason: 'undecodable' };
  }
}

const PROVIDER_KEY_BYTES = 32;
const IV_BYTES = 12;

/** True when `rawKey` is what encryptSecret/decryptSecret accept: base64url of exactly 32 bytes. */
export function isSecretKey(rawKey: string): boolean {
  try {
    return base64UrlDecodeBytes(rawKey).length === PROVIDER_KEY_BYTES;
  } catch {
    return false;
  }
}

// Shape only: a well-formed wrong key still passes and fails at decrypt. Checked up front so a
// truncated secret reads as our fault, never as a revoked grant.
export function requireProviderTokenKey(env: Pick<Env, 'PROVIDER_TOKEN_KEY'>): string | null {
  if (!isSecretKey(env.PROVIDER_TOKEN_KEY)) {
    logger.error('PROVIDER_TOKEN_KEY is missing or does not decode to 32 bytes');
    return null;
  }
  return env.PROVIDER_TOKEN_KEY;
}

const importSecretKey = cachedImport(async (rawKey) => {
  const bytes = base64UrlDecodeBytes(rawKey);
  if (bytes.length !== PROVIDER_KEY_BYTES) {
    throw new Error(`provider token key must decode to 32 bytes, got ${bytes.length}`);
  }
  return crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
});

/** One AES-GCM seal: the ciphertext and the IV it was sealed with, meaningless apart. */
export interface SealedSecret {
  readonly ciphertext: string;
  readonly iv: string;
}

export async function encryptSecret(plaintext: string, rawKey: string): Promise<SealedSecret> {
  const key = await importSecretKey(rawKey);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext)
  );
  return { ciphertext: base64UrlEncode(new Uint8Array(sealed)), iv: base64UrlEncode(iv) };
}

export async function decryptSecret(sealed: SealedSecret, rawKey: string): Promise<string> {
  const key = await importSecretKey(rawKey);
  const opened = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64UrlDecodeBytes(sealed.iv) },
    key,
    base64UrlDecodeBytes(sealed.ciphertext)
  );
  return decoder.decode(opened);
}
