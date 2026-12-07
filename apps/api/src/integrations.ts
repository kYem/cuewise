import type { AppDepsResolved } from './index';
import { eraseClient, type OAuthProvider } from './oauth/provider';
import { notionProvider } from './routes/notion';
import { resendProvider } from './routes/resend';

/** Each OAuth integration's `/v1/integrations/<id>` segment; middleware is registered per entry. */
export const OAUTH_INTEGRATION_IDS = ['notion', 'resend'] as const;

/** Every OAuth integration, for the work that spans them: account deletion and the parked-grant sweep. */
export function oauthProviders(
  deps: Pick<AppDepsResolved, 'notionClientFactory' | 'resendFetch'>
): OAuthProvider<unknown>[] {
  return [
    eraseClient(notionProvider(deps.notionClientFactory)),
    eraseClient(resendProvider(deps.resendFetch)),
  ];
}
