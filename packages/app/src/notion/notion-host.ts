import type { NotionConnection, NotionItems, NotionTables } from '@cuewise/shared';
import type { ConsentWindow } from '../integrations/connect-integration';

/** The Notion routes of the sync API client, declared structurally so this package stays off it. */
export interface NotionApi {
  getNotionConnection(): Promise<NotionConnection | null>;
  startNotion(returnUri: string, codeChallenge: string): Promise<string>;
  claimNotion(code: string, codeVerifier: string): Promise<void>;
  listNotionTables(): Promise<NotionTables>;
  selectNotionTable(dataSourceId: string, name: string): Promise<void>;
  listNotionItems(): Promise<NotionItems>;
  setNotionItemDone(pageId: string, done: boolean): Promise<void>;
  disconnectNotion(): Promise<void>;
}

/** What a host supplies to connect Notion; only the consent window is platform-specific. */
export interface NotionHost extends ConsentWindow {
  readonly api: NotionApi;
}
