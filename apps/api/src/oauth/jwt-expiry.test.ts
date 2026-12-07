import { describe, expect, it } from 'vitest';
import { jwtExpiry } from './jwt-expiry';

function jwt(payload: string): string {
  return `${btoa('{"alg":"none"}')}.${btoa(payload).replace(/=+$/, '')}.sig`;
}

describe('jwtExpiry', () => {
  it.each([
    ['no dot', 'opaque-token'],
    ['a payload that is not base64url', 'head.!!!.sig'],
    ['a payload that is not JSON', jwt('not json')],
    ['a string exp', jwt('{"exp":"1700000000"}')],
    ['no exp', jwt('{"sub":"u"}')],
  ])('answers null for %s', (_, token) => {
    expect(jwtExpiry(token)).toBeNull();
  });

  it('answers a numeric exp in milliseconds', () => {
    expect(jwtExpiry(jwt('{"exp":1700000000}'))).toBe(1_700_000_000_000);
  });
});
