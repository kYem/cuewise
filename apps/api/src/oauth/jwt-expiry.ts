import { base64UrlDecodeString } from '../crypto-utils';

/**
 * The `exp` of a JWT access token, in ms; null for a token that is not a JWT or names no expiry.
 * Unverified on purpose: it only schedules a renewal, and the provider still judges the token.
 */
export function jwtExpiry(token: string): number | null {
  const payload = token.split('.')[1];
  if (payload === undefined) {
    return null;
  }
  try {
    const exp = (JSON.parse(base64UrlDecodeString(payload)) as { exp?: unknown }).exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}
