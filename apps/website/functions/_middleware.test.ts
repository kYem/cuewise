import { describe, expect, it } from 'vitest';
import { applySecurityHeaders, onRequest } from './_middleware';

const DEMO_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://images.unsplash.com; font-src 'self'; connect-src 'self' https://api.cuewise.app; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

function makeUpstreamResponse(): Response {
  return new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } });
}

describe('applySecurityHeaders', () => {
  it('sends the locked-down site CSP for the home page', () => {
    const response = applySecurityHeaders('/', makeUpstreamResponse());
    expect(response.headers.get('Content-Security-Policy')).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://assets.cuewise.app; media-src 'self' https://assets.cuewise.app; font-src 'self' https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"
    );
  });

  it('sends the locked-down site CSP for an inner page', () => {
    const response = applySecurityHeaders('/privacy/', makeUpstreamResponse());
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  });

  it('sends the frame-friendly player CSP for /player.html', () => {
    const response = applySecurityHeaders('/player.html', makeUpstreamResponse());
    const csp = response.headers.get('Content-Security-Policy');
    expect(csp).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; frame-src https://www.youtube-nocookie.com; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors chrome-extension://abjkbnhoepcnmbabflkedbapbldnpkbf moz-extension: tauri://localhost"
    );
  });

  it('sends the same player CSP for the extensionless /player path', () => {
    const response = applySecurityHeaders('/player', makeUpstreamResponse());
    expect(response.headers.get('Content-Security-Policy')).toBe(
      applySecurityHeaders('/player.html', makeUpstreamResponse()).headers.get(
        'Content-Security-Policy'
      )
    );
  });

  it('lists every production embedder origin in frame-ancestors by default', () => {
    const csp = applySecurityHeaders('/player', makeUpstreamResponse()).headers.get(
      'Content-Security-Policy'
    );
    expect(csp).toContain('chrome-extension://abjkbnhoepcnmbabflkedbapbldnpkbf');
    expect(csp).toContain('moz-extension:');
    expect(csp).toContain('tauri://localhost');
  });

  it('omits the localhost dev origin from the default (non-localhost) player CSP', () => {
    const csp = applySecurityHeaders('/player', makeUpstreamResponse()).headers.get(
      'Content-Security-Policy'
    );
    expect(csp).not.toContain('http://localhost:1420');
  });

  it('adds the localhost dev origin to the player CSP for a request served from localhost', () => {
    const csp = applySecurityHeaders(
      '/player',
      makeUpstreamResponse(),
      undefined,
      true
    ).headers.get('Content-Security-Policy');
    expect(csp).toContain('http://localhost:1420');
    expect(csp).toContain('chrome-extension://abjkbnhoepcnmbabflkedbapbldnpkbf');
    expect(csp).toContain('tauri://localhost');
  });

  it('sets exactly one Content-Security-Policy header value on the site', () => {
    const response = applySecurityHeaders('/', makeUpstreamResponse());
    const values = [...response.headers.entries()].filter(
      ([name]) => name.toLowerCase() === 'content-security-policy'
    );
    expect(values).toHaveLength(1);
  });

  it('sets exactly one Content-Security-Policy header value on the player', () => {
    const response = applySecurityHeaders('/player.html', makeUpstreamResponse());
    const values = [...response.headers.entries()].filter(
      ([name]) => name.toLowerCase() === 'content-security-policy'
    );
    expect(values).toHaveLength(1);
  });

  it.each(['/demo', '/demo/', '/demo/index.html'])('sends the demo CSP for %s', (pathname) => {
    const response = applySecurityHeaders(pathname, makeUpstreamResponse());
    expect(response.headers.get('Content-Security-Policy')).toBe(DEMO_CSP);
  });

  it.each(['/promo', '/promo/', '/promo/index.html'])(
    'lets only the site frame the promo at %s',
    (pathname) => {
      const csp = applySecurityHeaders(pathname, makeUpstreamResponse()).headers.get(
        'Content-Security-Policy'
      );
      expect(csp).toBe(
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://assets.cuewise.app; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
      );
    }
  );

  it('marks the promo document noindex', () => {
    expect(
      applySecurityHeaders('/promo/', makeUpstreamResponse()).headers.get('X-Robots-Tag')
    ).toBe('noindex');
  });

  it('marks the demo document noindex and nothing else', () => {
    expect(applySecurityHeaders('/demo/', makeUpstreamResponse()).headers.get('X-Robots-Tag')).toBe(
      'noindex'
    );
    expect(
      applySecurityHeaders('/', makeUpstreamResponse()).headers.get('X-Robots-Tag')
    ).toBeNull();
  });

  it('keeps the site CSP for a path that only starts like the demo', () => {
    const response = applySecurityHeaders('/demonstration/', makeUpstreamResponse());
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  });

  it('sets exactly one Content-Security-Policy header value on the demo', () => {
    const response = applySecurityHeaders('/demo/', makeUpstreamResponse());
    const values = [...response.headers.entries()].filter(
      ([name]) => name.toLowerCase() === 'content-security-policy'
    );
    expect(values).toHaveLength(1);
  });

  it('sends HSTS and a locked-down Permissions-Policy on every response', () => {
    for (const pathname of ['/', '/privacy/', '/player.html', '/player', '/demo/']) {
      const response = applySecurityHeaders(pathname, makeUpstreamResponse());
      expect(response.headers.get('Strict-Transport-Security')).toBe(
        'max-age=63072000; includeSubDomains; preload'
      );
      expect(response.headers.get('Permissions-Policy')).toBe(
        'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
      );
    }
  });

  it('keeps X-Content-Type-Options and Referrer-Policy on every response', () => {
    for (const pathname of ['/', '/player.html']) {
      const response = applySecurityHeaders(pathname, makeUpstreamResponse());
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(response.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    }
  });

  it('never sends X-Frame-Options — frame-ancestors is the sole framing control', () => {
    for (const pathname of ['/', '/player.html', '/player', '/demo/']) {
      const response = applySecurityHeaders(pathname, makeUpstreamResponse());
      expect(response.headers.get('X-Frame-Options')).toBeNull();
    }
  });

  it('preserves headers already set by the upstream response', () => {
    const response = applySecurityHeaders('/', makeUpstreamResponse());
    expect(response.headers.get('Content-Type')).toBe('text/html');
  });
});

describe('onRequest', () => {
  it('reads the pathname from the request and applies the matching CSP', async () => {
    const response = await onRequest({
      request: new Request('https://cuewise.app/player.html?v=jfKfPfyJRdk'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.headers.get('Content-Security-Policy')).toContain(
      'frame-src https://www.youtube-nocookie.com'
    );
  });

  it('includes the localhost dev origin for a request served from localhost', async () => {
    const response = await onRequest({
      request: new Request('http://localhost:8788/player'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    const csp = response.headers.get('Content-Security-Policy');
    expect(csp).toContain('http://localhost:1420');
    expect(csp).toContain('chrome-extension://abjkbnhoepcnmbabflkedbapbldnpkbf');
    expect(csp).toContain('tauri://localhost');
  });

  it('omits the localhost dev origin for a request served from cuewise.app', async () => {
    const response = await onRequest({
      request: new Request('https://cuewise.app/player'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    const csp = response.headers.get('Content-Security-Policy');
    expect(csp).not.toContain('http://localhost:1420');
    expect(csp).toContain('chrome-extension://abjkbnhoepcnmbabflkedbapbldnpkbf');
    expect(csp).toContain('tauri://localhost');
  });

  it('301-redirects a www host to its bare host, preserving path and query', async () => {
    const response = await onRequest({
      request: new Request('https://www.cuewise.app/privacy/?ref=newsletter'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('https://cuewise.app/privacy/?ref=newsletter');
  });

  it('301-redirects the production pages.dev host to cuewise.app, preserving path and query', async () => {
    const response = await onRequest({
      request: new Request('https://cuewise.pages.dev/momentum-alternatives/?ref=search'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe(
      'https://cuewise.app/momentum-alternatives/?ref=search'
    );
  });

  it('serves a branch preview on pages.dev without redirecting', async () => {
    const response = await onRequest({
      request: new Request('https://my-branch.cuewise.pages.dev/'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.status).toBe(200);
  });

  it('never renders the mirrored page when redirecting www', async () => {
    let originInvoked = false;
    const response = await onRequest({
      request: new Request('https://www.cuewise.app/'),
      next: () => {
        originInvoked = true;
        return Promise.resolve(makeUpstreamResponse());
      },
    });
    expect(response.status).toBe(301);
    expect(originInvoked).toBe(false);
  });

  it('keeps HSTS on the www redirect so the preload contract holds on both hosts', async () => {
    const response = await onRequest({
      request: new Request('https://www.cuewise.app/'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.headers.get('Strict-Transport-Security')).toBe(
      'max-age=63072000; includeSubDomains; preload'
    );
  });

  it('redirects a top-level visit to the demo back to the homepage', async () => {
    let originInvoked = false;
    const response = await onRequest({
      request: new Request('https://cuewise.app/demo/', {
        headers: { 'Sec-Fetch-Dest': 'document' },
      }),
      next: () => {
        originInvoked = true;
        return Promise.resolve(makeUpstreamResponse());
      },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('https://cuewise.app/');
    expect(originInvoked).toBe(false);
  });

  it('serves the demo to a frame', async () => {
    const response = await onRequest({
      request: new Request('https://cuewise.app/demo/', {
        headers: { 'Sec-Fetch-Dest': 'iframe' },
      }),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Security-Policy')).toBe(DEMO_CSP);
  });

  it('serves the demo when the browser sends no Sec-Fetch-Dest', async () => {
    const response = await onRequest({
      request: new Request('https://cuewise.app/demo/'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.status).toBe(200);
  });

  it('serves the apex host without redirecting', async () => {
    const response = await onRequest({
      request: new Request('https://cuewise.app/privacy/'),
      next: () => Promise.resolve(makeUpstreamResponse()),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('Location')).toBeNull();
  });
});
