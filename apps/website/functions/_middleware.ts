// Cloudflare Pages applies every matching `_headers` rule and browsers enforce
// the *intersection* of duplicate CSP headers — a global rule plus a
// player- or demo-specific one would silently break the embed. Middleware sets
// exactly one CSP per response instead, and is unit-testable (see _middleware.test.ts).

const SITE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: https://assets.cuewise.app",
  "media-src 'self' https://assets.cuewise.app",
  "font-src 'self' https://fonts.gstatic.com",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

// Legitimate embedders that ship: the published extension (id is src/lib/site.ts's
// storeUrl — a re-key must update both or the embed silently breaks), the Firefox add-on
// (moz-extension:, scheme-wide because each install gets a random UUID origin) and the
// macOS app (tauri://localhost). The `tauri dev` origin is appended only for requests
// served from localhost — see isLocalhostHost — so prod never emits a dev origin.
const PLAYER_FRAME_ANCESTORS =
  'chrome-extension://abjkbnhoepcnmbabflkedbapbldnpkbf moz-extension: tauri://localhost';
const LOCALHOST_DEV_ORIGIN = 'http://localhost:1420';

function defaultPlayerFrameAncestors(isLocalhostRequest: boolean): string {
  return isLocalhostRequest
    ? `${PLAYER_FRAME_ANCESTORS} ${LOCALHOST_DEV_ORIGIN}`
    : PLAYER_FRAME_ANCESTORS;
}

// Host, not hostname, so a bare "localhost" and a ported "localhost:8788" both match.
function isLocalhostHost(host: string): boolean {
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('localhost:') ||
    host.startsWith('127.0.0.1:')
  );
}

// frame-ancestors is a parameter (default: defaultPlayerFrameAncestors above) so tests
// can prove enforcement against an arbitrary embedder id without duplicating the
// other seven directives — see apps/browser-extension/e2e/player-frame-ancestors.spec.ts.
function buildPlayerCsp(frameAncestors: string): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    'frame-src https://www.youtube-nocookie.com',
    "img-src 'self' data:",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${frameAncestors}`,
  ].join('; ');
}

const PLAYER_PATHS = new Set(['/player', '/player.html']);

const DEMO_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com",
  "font-src 'self'",
  "connect-src 'self' https://api.cuewise.app",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

const DEMO_PATHS = new Set(['/demo', '/demo/', '/demo/index.html']);

// The homepage hero frames the promo walkthrough; beyond its own files it loads only the wallpapers.
const PROMO_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://assets.cuewise.app",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

const PROMO_PATHS = new Set(['/promo', '/promo/', '/promo/index.html']);

/**
 * Sets the response's security headers: the player's frame-friendly CSP for its two paths,
 * the demo's and the promo's own-site-only CSPs (plus noindex) for their three each, the locked-down site CSP otherwise.
 * No X-Frame-Options is sent anywhere: it has no allowlist form, so `frame-ancestors`
 * (which does) fully replaces it in the browsers we target.
 */
export function applySecurityHeaders(
  pathname: string,
  response: Response,
  playerFrameAncestors?: string,
  isLocalhostRequest = false
): Response {
  const headers = new Headers(response.headers);
  const frameAncestors = playerFrameAncestors ?? defaultPlayerFrameAncestors(isLocalhostRequest);

  if (PLAYER_PATHS.has(pathname)) {
    headers.set('Content-Security-Policy', buildPlayerCsp(frameAncestors));
  } else if (PROMO_PATHS.has(pathname)) {
    headers.set('Content-Security-Policy', PROMO_CSP);
    headers.set('X-Robots-Tag', 'noindex');
  } else if (DEMO_PATHS.has(pathname)) {
    headers.set('Content-Security-Policy', DEMO_CSP);
    headers.set('X-Robots-Tag', 'noindex');
  } else {
    headers.set('Content-Security-Policy', SITE_CSP);
  }
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const PAGES_PRODUCTION_HOST = 'cuewise.pages.dev';

function canonicalHostFor(hostname: string): string {
  if (hostname === PAGES_PRODUCTION_HOST) {
    return 'cuewise.app';
  }
  return hostname.replace(/^www\./, '');
}

interface MiddlewareContext {
  request: Request;
  next: () => Promise<Response>;
}

export async function onRequest(context: MiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);

  const canonicalHost = canonicalHostFor(url.hostname);
  if (canonicalHost !== url.hostname) {
    url.hostname = canonicalHost;
    const redirect = new Response(null, { status: 301, headers: { Location: url.toString() } });
    return applySecurityHeaders(url.pathname, redirect);
  }

  // The demo is only for the homepage's frame; a person opening it in a tab goes home.
  if (
    DEMO_PATHS.has(url.pathname) &&
    context.request.headers.get('Sec-Fetch-Dest') === 'document'
  ) {
    const redirect = new Response(null, {
      status: 302,
      headers: { Location: new URL('/', url).toString() },
    });
    return applySecurityHeaders(url.pathname, redirect);
  }

  const response = await context.next();
  return applySecurityHeaders(url.pathname, response, undefined, isLocalhostHost(url.host));
}
