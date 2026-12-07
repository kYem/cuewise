import { base64UrlDecodeString } from '../crypto-utils';

// Unverified on purpose: the expiry only schedules a renewal, and the provider still judges the token.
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
