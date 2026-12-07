import { logger } from '@cuewise/shared';
import type { MiddlewareHandler } from 'hono';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { type AuthVars, requireSession } from './auth-middleware';
import { resolveAllowedOrigin } from './cors';
import { D1SyncStore } from './d1-store';
import type { Env } from './env';
import { OAUTH_INTEGRATION_IDS } from './integrations';
import { ipRateLimit } from './ip-rate-limit';
import { createNotionClient, type NotionClient } from './notion-client';
import { callbackPath } from './oauth/provider';
import { problem } from './problem-details';
import { rateLimit } from './rate-limit';
import type { ResendFetch } from './resend-client';
import { registerAccountRoutes } from './routes/account';
import { registerAppleRoutes } from './routes/apple';
import { registerAuthRoutes } from './routes/auth';
import { registerChangesRoutes } from './routes/changes';
import {
  exchangeGoogleCode,
  type GoogleCodeExchanger,
  registerGoogleRoutes,
} from './routes/google';
import { registerKeysRoutes } from './routes/keys';
import { registerNotionRoutes } from './routes/notion';
import { registerPairingsRoutes } from './routes/pairings';
import { registerResendRoutes } from './routes/resend';
import { registerSessionsRoutes } from './routes/sessions';
import { registerWeatherRoutes, type UpstreamFetch } from './routes/weather';
import type { SyncStore } from './store';
import { type IdTokenVerifier, verifyAppleIdToken, verifyGoogleIdToken } from './verifiers';

export type AppDeps = {
  storeFactory?: (db: D1Database) => SyncStore;
  googleVerifier?: IdTokenVerifier;
  appleVerifier?: IdTokenVerifier;
  googleCodeExchanger?: GoogleCodeExchanger;
  weatherUpstream?: UpstreamFetch;
  notionClientFactory?: (env: Env) => NotionClient;
  resendFetch?: ResendFetch;
};

export type AppDepsResolved = Required<AppDeps>;

type IntegrationMiddleware = MiddlewareHandler<{ Bindings: Env } & AuthVars>;

/** Applies `inner` to every route under an integration's prefix except the provider's own redirect. */
function exceptCallback(providerId: string, inner: IntegrationMiddleware): IntegrationMiddleware {
  return (c, next) => {
    if (c.req.path === callbackPath(providerId)) {
      return next();
    }
    return inner(c, next);
  };
}

export function createApp(deps: AppDeps = {}): Hono<{ Bindings: Env } & AuthVars> {
  const resolved: AppDepsResolved = {
    storeFactory: deps.storeFactory ?? ((db) => new D1SyncStore(db)),
    googleVerifier: deps.googleVerifier ?? verifyGoogleIdToken,
    appleVerifier: deps.appleVerifier ?? verifyAppleIdToken,
    googleCodeExchanger: deps.googleCodeExchanger ?? exchangeGoogleCode,
    weatherUpstream: deps.weatherUpstream ?? ((url, init) => fetch(url, init)),
    notionClientFactory: deps.notionClientFactory ?? ((env) => createNotionClient(env)),
    resendFetch: deps.resendFetch ?? ((url, init) => fetch(url, init)),
  };
  const app = new Hono<{ Bindings: Env } & AuthVars>();

  // CORS first: a preflight OPTIONS carries no Authorization, so this must answer it
  // before the auth/rate-limit middleware below would 401/429 it. Origin is echoed from
  // an allowlist (never `*`); the extension and Tauri clients don't rely on this at all.
  app.use(
    '/v1/*',
    cors({
      origin: (origin, c) => resolveAllowedOrigin(origin, c.env),
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type'],
      maxAge: 86_400,
    })
  );

  app.get('/v1/health', (c) => {
    return c.json({ status: 'ok' });
  });

  // Middleware must be registered before the route modules below — Hono silently
  // skips middleware registered after a matching route.
  const auth = requireSession((env) => resolved.storeFactory(env.DB));
  // Hono's `/*` wildcard already matches the bare prefix — see the rate-limit
  // registration below, which relies on the same behavior.
  app.use('/v1/changes/*', auth);
  app.use('/v1/keys/*', auth);
  app.use('/v1/sessions/*', auth);
  app.use('/v1/pairings/*', auth);
  app.use('/v1/export', auth);
  app.use('/v1/account', auth);
  app.use('/v1/auth/logout', auth);
  // Every integration route but its callback, which the provider itself redirects to. Enumerating
  // them was how a new one silently shipped unauthenticated, since Hono skips middleware added after it.
  for (const id of OAUTH_INTEGRATION_IDS) {
    app.use(`/v1/integrations/${id}/*`, exceptCallback(id, auth));
  }

  const perTokenRateLimit = rateLimit((env) => resolved.storeFactory(env.DB), {
    limit: 60,
    windowMs: 60_000,
  });
  app.use('/v1/changes/*', perTokenRateLimit);
  app.use('/v1/keys/*', perTokenRateLimit);
  app.use('/v1/sessions/*', perTokenRateLimit);
  app.use('/v1/pairings/*', perTokenRateLimit);
  app.use('/v1/export', perTokenRateLimit);
  app.use('/v1/account', perTokenRateLimit);
  for (const id of OAUTH_INTEGRATION_IDS) {
    app.use(`/v1/integrations/${id}/*`, exceptCallback(id, perTokenRateLimit));
  }

  // Unauthenticated, so only an IP-keyed limiter applies here.
  const authSurfaceRateLimit = ipRateLimit();
  app.use('/v1/auth/token', authSurfaceRateLimit);
  app.use('/v1/auth/apple/start', authSurfaceRateLimit);
  app.use('/v1/auth/apple/callback', authSurfaceRateLimit);
  app.use('/v1/auth/google/start', authSurfaceRateLimit);
  app.use('/v1/auth/google/callback', authSurfaceRateLimit);
  for (const id of OAUTH_INTEGRATION_IDS) {
    app.use(callbackPath(id), authSurfaceRateLimit);
  }
  // Separate instances, because counters are per-middleware and these three surfaces fail
  // differently: sign-in must never be locked out by weather traffic, and a forecast is
  // fetched at most twice an hour per device while a search fires as the user types. One
  // shared 30/min bucket would let a few colleagues behind an office NAT spend it all.
  app.use('/v1/weather', ipRateLimit({ limit: 120, windowMs: 60_000 }));
  app.use('/v1/weather/search', ipRateLimit({ limit: 60, windowMs: 60_000 }));

  registerAuthRoutes(app, resolved);
  registerAppleRoutes(app, resolved);
  registerGoogleRoutes(app, resolved);
  registerChangesRoutes(app, resolved);
  registerKeysRoutes(app, resolved);
  registerSessionsRoutes(app, resolved);
  registerPairingsRoutes(app, resolved);
  registerAccountRoutes(app, resolved);
  registerWeatherRoutes(app, resolved);
  registerNotionRoutes(app, resolved);
  registerResendRoutes(app, resolved);

  app.notFound(() => {
    return problem('not_found');
  });
  app.onError((err) => {
    logger.error('Unhandled API error', err);
    return problem('internal');
  });
  return app;
}

export default createApp();
