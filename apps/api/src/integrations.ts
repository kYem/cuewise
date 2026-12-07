import type { AppDepsResolved } from './index';
import { eraseClient, type OAuthProvider } from './oauth/provider';
import { notionProvider } from './routes/notion';

/** Every OAuth integration, for the work that spans them: account deletion and the parked-grant sweep. */
export function oauthProviders(
  deps: Pick<AppDepsResolved, 'notionClientFactory'>
): OAuthProvider<unknown>[] {
  return [eraseClient(notionProvider(deps.notionClientFactory))];
}
