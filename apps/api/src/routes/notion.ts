import { logger } from '@cuewise/shared';
import type { Hono } from 'hono';
import type { AuthVars } from '../auth-middleware';
import type { Env } from '../env';
import { parseJsonBody } from '../http';
import type { AppDepsResolved } from '../index';
import type { NotionClient } from '../notion-client';
import { NotionResourceError, NotionUnavailableError } from '../notion-client';
import {
  type CompletionProperty,
  completionPropertyNamed,
  completionWrite,
  findCompletionProperty,
  parseCompletionProperty,
} from '../notion-schema';
import { registerOAuthConnectRoutes } from '../oauth/connect-routes';
import {
  type OpenGrant,
  openGrant,
  type ParkedGrantSweep,
  revokeDisplacedGrant as revokeDisplaced,
  revokeExpiredParkedGrants as sweepParkedGrants,
  withFreshToken,
} from '../oauth/grant-lifecycle';
import { callbackPath, eraseClient, type OAuthProvider } from '../oauth/provider';
import { problem } from '../problem-details';
import type { ProviderConnection, ReplacedGrant, SyncStore } from '../store';

const PROVIDER = 'notion';
// A display label only: a longer title is cut, never refused, since Notion does not cap it.
const MAX_TABLE_NAME_LENGTH = 200;
const NOTION_AUTHORIZE_URL = 'https://api.notion.com/v1/oauth/authorize';
/** Notion redirects here itself, so it is the one route under the prefix that carries no session. */
export const NOTION_CALLBACK_PATH = callbackPath(PROVIDER);

export function notionProvider(
  createClient: (env: Env) => NotionClient
): OAuthProvider<NotionClient> {
  return {
    id: PROVIDER,
    label: 'Notion',
    createClient,
    tokens: (client) => ({
      exchangeCode: (code) => client.exchangeCode(code),
      refreshGrant: (refreshToken) => client.refreshGrant(refreshToken),
      // The access token, never the refresh token: see `NotionClient.revokeToken`.
      revokeGrant: ({ accessToken }) => client.revokeToken(accessToken),
    }),
    credentialsConfigured(env) {
      if (!env.NOTION_CLIENT_ID || !env.NOTION_CLIENT_SECRET) {
        logger.error('Notion integration credentials are not configured');
        return false;
      }
      return true;
    },
    authorizeUrl(env, { redirectUri, state }) {
      const url = new URL(NOTION_AUTHORIZE_URL);
      url.searchParams.set('client_id', env.NOTION_CLIENT_ID);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('owner', 'user');
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('state', state);
      return url;
    },
    upstreamPkce: false,
    extraProblem(error, userId) {
      if (!(error instanceof NotionResourceError)) {
        return null;
      }
      // The reason carries restricted_resource vs object_not_found: a permission the token lacks
      // looks identical to a deleted table without it.
      logger.warn('Notion resource unreachable', { userId, reason: error.message });
      return problem('provider_table_unavailable');
    },
  };
}

export function revokeDisplacedGrant(
  client: NotionClient,
  replaced: ReplacedGrant,
  stored: ReplacedGrant,
  env: Env,
  userId: string
): Promise<boolean> {
  return revokeDisplaced(
    notionProvider(() => client),
    client,
    replaced,
    stored,
    env,
    userId
  );
}

/** For the daily cron, Notion alone; the worker sweeps every provider through `oauth/`. */
export function revokeExpiredParkedGrants(
  store: SyncStore,
  client: NotionClient,
  env: Env,
  now: number
): Promise<ParkedGrantSweep> {
  return sweepParkedGrants(store, [eraseClient(notionProvider(() => client))], env, now);
}

// Notion ids are UUIDs, dashed or not. Anything else is not an id, and would ride into an
// upstream URL path otherwise.
const NOTION_ID_RE =
  /^[0-9a-f]{32}$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A table picked before the property was persisted has no completion, and a stored value that no
// longer parses is treated alike: the picker re-runs and stores both again.
function storedSelection(
  connection: ProviderConnection
): { dataSourceId: string; completion: CompletionProperty } | null {
  const completion = parseCompletionProperty(connection.completionProperty);
  if (connection.dataSourceId === null || completion === null) {
    return null;
  }
  return { dataSourceId: connection.dataSourceId, completion };
}

function invalidId(pointer: string): Response {
  return problem('invalid_request', {
    errors: [{ pointer, detail: 'must be a Notion id (a UUID, with or without dashes).' }],
  });
}

type WriteOutcome =
  | 'written'
  | 'unusable'
  | 'no_todo_group'
  | 'page_gone'
  | 'not_in_table'
  | 'write_forbidden';

function isSameNotionId(a: string, b: string): boolean {
  return a.replaceAll('-', '').toLowerCase() === b.replaceAll('-', '').toLowerCase();
}

export function registerNotionRoutes(
  app: Hono<{ Bindings: Env } & AuthVars>,
  deps: AppDepsResolved
): void {
  const provider = notionProvider(deps.notionClientFactory);

  function open(env: Env, userId: string): Promise<OpenGrant<NotionClient> | Response> {
    return openGrant(provider, deps.storeFactory(env.DB), env, userId);
  }

  registerOAuthConnectRoutes(app, deps, provider);

  app.get('/v1/integrations/notion/tables', async (c) => {
    const grant = await open(c.env, c.get('userId'));
    if (grant instanceof Response) {
      return grant;
    }
    const found = await withFreshToken(grant, (token) => grant.client.searchDataSources(token));
    if (found instanceof Response) {
      return found;
    }
    return c.json({
      workspace: grant.connection.workspace,
      tables: found.tables,
      truncated: found.truncated,
    });
  });

  // No Notion call: settings reads the connection without spending the integration's rate limit.
  app.get('/v1/integrations/notion', async (c) => {
    const connection = await deps
      .storeFactory(c.env.DB)
      .getProviderConnection(c.get('userId'), PROVIDER);
    if (connection === null) {
      return problem('provider_not_connected');
    }
    return c.json({
      workspace: connection.workspace,
      dataSourceId: connection.dataSourceId,
      tableName: connection.dataSourceName,
    });
  });

  app.put('/v1/integrations/notion/selection', async (c) => {
    const body = await parseJsonBody(c);
    if (body instanceof Response) {
      return body;
    }
    const record = body as { dataSourceId?: unknown; name?: unknown } | null;
    const dataSourceId = record === null ? undefined : record.dataSourceId;
    if (typeof dataSourceId !== 'string' || !NOTION_ID_RE.test(dataSourceId)) {
      return invalidId('/dataSourceId');
    }
    const name = record === null ? undefined : record.name;
    if (name !== undefined && typeof name !== 'string') {
      return problem('invalid_request', {
        errors: [{ pointer: '/name', detail: 'name must be a string.' }],
      });
    }
    const grant = await open(c.env, c.get('userId'));
    if (grant instanceof Response) {
      return grant;
    }
    const schema = await withFreshToken(grant, (token) =>
      grant.client.getPropertySchemas(token, dataSourceId)
    );
    if (schema instanceof Response) {
      return schema;
    }
    const property = findCompletionProperty(schema);
    if (property === null) {
      return problem('provider_schema_unusable');
    }
    const trimmed = typeof name === 'string' ? name.trim().slice(0, MAX_TABLE_NAME_LENGTH) : '';
    const stored = await grant.store.setProviderSelection(grant.userId, PROVIDER, {
      dataSourceId,
      dataSourceName: trimmed === '' ? null : trimmed,
      completionProperty: JSON.stringify(property),
    });
    if (!stored) {
      logger.warn('Notion grant was disconnected while a table was being picked', {
        userId: grant.userId,
      });
      return problem('provider_not_connected');
    }
    return c.json({ dataSourceId, completion: property.kind });
  });

  app.get('/v1/integrations/notion/items', async (c) => {
    const grant = await open(c.env, c.get('userId'));
    if (grant instanceof Response) {
      return grant;
    }
    const selection = storedSelection(grant.connection);
    if (selection === null) {
      return problem('provider_table_unselected');
    }
    const { dataSourceId, completion } = selection;
    // Re-read every time: a renamed property must surface as a prompt, not as an empty list.
    const result = await withFreshToken(grant, async (token) => {
      const schema = await grant.client.getPropertySchemas(token, dataSourceId);
      const property = completionPropertyNamed(schema, completion.name);
      if (property === null) {
        return null;
      }
      return grant.client.queryRows(token, dataSourceId, property);
    });
    if (result instanceof Response) {
      return result;
    }
    if (result === null) {
      return problem('provider_schema_unusable');
    }
    return c.json({
      workspace: grant.connection.workspace,
      items: result.items,
      truncated: result.truncated,
    });
  });

  app.patch('/v1/integrations/notion/items/:pageId', async (c) => {
    const pageId = c.req.param('pageId');
    if (!NOTION_ID_RE.test(pageId)) {
      return invalidId('/pageId');
    }
    const body = await parseJsonBody(c);
    if (body instanceof Response) {
      return body;
    }
    const record = body as { done?: unknown } | null;
    const done = record === null ? undefined : record.done;
    if (typeof done !== 'boolean') {
      return problem('invalid_request', {
        errors: [{ pointer: '/done', detail: 'done must be a boolean.' }],
      });
    }
    const grant = await open(c.env, c.get('userId'));
    if (grant instanceof Response) {
      return grant;
    }
    const selection = storedSelection(grant.connection);
    if (selection === null) {
      return problem('provider_table_unselected');
    }
    const { dataSourceId, completion } = selection;
    const writeCompletionTo = async (
      token: string,
      property: CompletionProperty
    ): Promise<WriteOutcome> => {
      // Refused rather than written as a cleared status: a schema condition the user can fix.
      const write = completionWrite(property, done);
      if (write === null) {
        return 'no_todo_group';
      }
      // A page 404 can mean its table is gone too: probing lets that read as table_unavailable.
      const probeTable = (): Promise<unknown> =>
        grant.client.getPropertySchemas(token, dataSourceId);
      let notInTable = false;
      try {
        // A list read before the table changed can still name this page, and the completion
        // property is the new table's: written elsewhere it would complete an unmirrored task.
        const parent = await grant.client.getPageDataSource(token, pageId);
        if (parent === null || !isSameNotionId(parent, dataSourceId)) {
          notInTable = true;
        } else {
          await grant.client.setCompletion(token, pageId, write);
        }
      } catch (error) {
        // On the PAGE, not the table: a 404 is a row someone deleted, a 403 a write Notion refused
        // for that token (permission or a workspace block limit). Neither un-picks the table.
        if (error instanceof NotionResourceError) {
          logger.warn('Notion refused the page write', {
            userId: grant.userId,
            reason: error.message,
          });
          if (error.status === 404) {
            await probeTable();
            return 'page_gone';
          }
          return 'write_forbidden';
        }
        throw error;
      }
      if (notInTable) {
        await probeTable();
        return 'not_in_table';
      }
      return 'written';
    };
    // The schema is read only when the stored property looks stale: Notion rejected the write
    // (400 validation_error) or the stored property has no To-do option to un-complete with.
    const outcome = await withFreshToken(grant, async (token): Promise<WriteOutcome> => {
      let rejection: unknown = null;
      try {
        const first = await writeCompletionTo(token, completion);
        if (first !== 'no_todo_group') {
          return first;
        }
      } catch (error) {
        if (!(error instanceof NotionUnavailableError) || error.status !== 400) {
          throw error;
        }
        rejection = error;
      }
      const schema = await grant.client.getPropertySchemas(token, dataSourceId);
      const fresh = completionPropertyNamed(schema, completion.name);
      if (fresh === null) {
        return 'unusable';
      }
      if (JSON.stringify(fresh) === JSON.stringify(completion)) {
        if (rejection !== null) {
          throw rejection;
        }
        return 'no_todo_group';
      }
      return writeCompletionTo(token, fresh);
    });
    if (outcome instanceof Response) {
      return outcome;
    }
    if (outcome === 'unusable') {
      return problem('provider_schema_unusable');
    }
    if (outcome === 'no_todo_group') {
      return problem('provider_todo_group_missing');
    }
    if (outcome === 'page_gone') {
      return problem('not_found', { detail: 'That task no longer exists in Notion.' });
    }
    if (outcome === 'not_in_table') {
      return problem('not_found', { detail: 'That task is not in the connected Notion table.' });
    }
    if (outcome === 'write_forbidden') {
      return problem('provider_write_forbidden');
    }
    // biome-ignore lint/suspicious/noUnusedExpressions: compile-time exhaustiveness check
    outcome satisfies 'written';
    return c.body(null, 204);
  });
}
