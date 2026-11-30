import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
  isLocalhostOrigin,
  matchesAllowedOrigin,
  parseAllowedOrigins,
  resolveAllowedOrigin,
} from './cors';
import type { Env } from './env';
import app from './index';

const WEB_ORIGIN = 'https://app.cuewise.app';
const DEV_ORIGIN = 'http://localhost:1420';
const PREVIEWS = 'https://*.cuewise.pages.dev';
const PREVIEW_ORIGIN = 'https://claude-homepage-daylight.cuewise.pages.dev';

function envWith(overrides: Partial<Env>): typeof env {
  return { ...env, ...overrides } as typeof env;
}

describe('parseAllowedOrigins', () => {
  it('returns an empty list for an undefined var', () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
  });

  it('splits, trims, and drops empty entries', () => {
    expect(parseAllowedOrigins(` ${WEB_ORIGIN} , ,https://x.dev `)).toEqual([
      WEB_ORIGIN,
      'https://x.dev',
    ]);
  });
});

describe('isLocalhostOrigin', () => {
  it('accepts http(s) loopback origins on any port', () => {
    expect(isLocalhostOrigin('http://localhost:1420')).toBe(true);
    expect(isLocalhostOrigin('https://localhost')).toBe(true);
    expect(isLocalhostOrigin('http://127.0.0.1:8787')).toBe(true);
    expect(isLocalhostOrigin('http://app.localhost:3000')).toBe(true);
  });

  it('rejects non-loopback, non-http, and malformed origins', () => {
    expect(isLocalhostOrigin('https://app.cuewise.app')).toBe(false);
    expect(isLocalhostOrigin('http://localhost.evil.com')).toBe(false);
    expect(isLocalhostOrigin('file://localhost')).toBe(false);
    expect(isLocalhostOrigin('not-a-url')).toBe(false);
  });
});

describe('matchesAllowedOrigin', () => {
  it('matches a plain entry only exactly', () => {
    expect(matchesAllowedOrigin(WEB_ORIGIN, WEB_ORIGIN)).toBe(true);
    expect(matchesAllowedOrigin('https://x.app.cuewise.app', WEB_ORIGIN)).toBe(false);
  });

  it('matches any https subdomain of a wildcard entry', () => {
    expect(matchesAllowedOrigin(PREVIEW_ORIGIN, PREVIEWS)).toBe(true);
    expect(matchesAllowedOrigin('https://bdf87640.cuewise.pages.dev', PREVIEWS)).toBe(true);
  });

  it('rejects the bare domain, look-alikes, http, ports and malformed origins', () => {
    expect(matchesAllowedOrigin('https://cuewise.pages.dev', PREVIEWS)).toBe(false);
    expect(matchesAllowedOrigin('https://evilcuewise.pages.dev', PREVIEWS)).toBe(false);
    expect(matchesAllowedOrigin('https://cuewise.pages.dev.evil.example', PREVIEWS)).toBe(false);
    expect(matchesAllowedOrigin('https://x.cuewise.pages.dev.evil.example', PREVIEWS)).toBe(false);
    expect(matchesAllowedOrigin('http://x.cuewise.pages.dev', PREVIEWS)).toBe(false);
    expect(matchesAllowedOrigin('https://x.cuewise.pages.dev:8443', PREVIEWS)).toBe(false);
    expect(matchesAllowedOrigin('https://x.cuewise.pages.dev/', PREVIEWS)).toBe(false);
    expect(matchesAllowedOrigin('not-a-url', PREVIEWS)).toBe(false);
  });
});

describe('resolveAllowedOrigin', () => {
  it('echoes a preview origin matched by a wildcard entry', () => {
    const withPreviews = envWith({ ALLOWED_ORIGINS: `${WEB_ORIGIN},${PREVIEWS}` });
    expect(resolveAllowedOrigin(PREVIEW_ORIGIN, withPreviews)).toBe(PREVIEW_ORIGIN);
  });

  it('denies a missing origin (non-browser request)', () => {
    expect(resolveAllowedOrigin(undefined, envWith({}))).toBeNull();
    expect(resolveAllowedOrigin('', envWith({}))).toBeNull();
  });

  it('echoes an origin listed in ALLOWED_ORIGINS, with or without dev mode', () => {
    const withList = envWith({ ALLOWED_ORIGINS: `${WEB_ORIGIN},https://x.dev` });
    expect(resolveAllowedOrigin(WEB_ORIGIN, withList)).toBe(WEB_ORIGIN);
  });

  it('allows localhost only when DEV_FAKE_AUTH is on', () => {
    expect(resolveAllowedOrigin(DEV_ORIGIN, envWith({ DEV_FAKE_AUTH: '1' }))).toBe(DEV_ORIGIN);
    expect(resolveAllowedOrigin(DEV_ORIGIN, envWith({ DEV_FAKE_AUTH: undefined }))).toBeNull();
  });

  it('denies an unlisted non-localhost origin in production', () => {
    expect(
      resolveAllowedOrigin('https://evil.example', envWith({ ALLOWED_ORIGINS: WEB_ORIGIN }))
    ).toBeNull();
  });
});

describe('CORS middleware wiring', () => {
  it('answers a preflight OPTIONS from an allowed dev origin with 204 + CORS headers', async () => {
    const res = await app.request(
      '/v1/changes',
      {
        method: 'OPTIONS',
        headers: { Origin: DEV_ORIGIN, 'Access-Control-Request-Method': 'GET' },
      },
      envWith({ DEV_FAKE_AUTH: '1' })
    );
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(DEV_ORIGIN);
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('GET');
    // Every method the routes actually use — a route added without its method here preflight-fails
    // from a browser origin while working fine from the extension and Tauri clients.
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(res.headers.get('Access-Control-Allow-Methods')).toContain(method);
    }
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });

  it('adds Access-Control-Allow-Origin to an actual response from an allowed origin', async () => {
    const res = await app.request(
      '/v1/health',
      { headers: { Origin: WEB_ORIGIN } },
      envWith({ ALLOWED_ORIGINS: WEB_ORIGIN })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(WEB_ORIGIN);
  });

  it('omits the CORS header for a disallowed origin', async () => {
    const res = await app.request(
      '/v1/health',
      { headers: { Origin: 'https://evil.example' } },
      envWith({ ALLOWED_ORIGINS: WEB_ORIGIN })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('does not allow localhost through CORS when DEV_FAKE_AUTH is off', async () => {
    const res = await app.request(
      '/v1/health',
      { headers: { Origin: DEV_ORIGIN } },
      envWith({ DEV_FAKE_AUTH: undefined })
    );
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
