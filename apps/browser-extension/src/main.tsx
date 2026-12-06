import type { InboxSettingsHosts, NotionHost, SettingsSection, SyncController } from '@cuewise/app';
import {
  App,
  createGmailInboxHost,
  createGmailInboxSource,
  createInboxSettingsSection,
  createNotionSettingsSection,
  createResendInboxSource,
  isGmailInboxEnabled,
  isNotionEnabled,
  offerInboxWidget,
  PomodoroPipProvider,
  useToastStore,
} from '@cuewise/app';
import '@fontsource/inter/300.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/newsreader/500.css';
import '@fontsource/newsreader/500-italic.css';
import '@cuewise/app/styles.css';
import { configurePlatform } from '@cuewise/shared';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { createChromeGmailAuth, hasGoogleOAuthClient } from './inbox/chrome-gmail-auth';
import { requestBackgroundInboxCheck } from './inbox/inbox-check-message';
import { initializeLogger } from './lib/logger-config';
import { createChromeNotionHost } from './notion/chrome-notion-host';
import { configureChromePlatform } from './platform';
import { BridgeSyncController } from './sync/bridge-sync-controller';
import { ChromeRuntimeSyncSink } from './sync/chrome-runtime-sync-sink';
import { createExtensionApiClient } from './sync/extension-api-client';

// Initialize logger configuration based on environment
initializeLogger();

// Bind the Chrome scheduler/notifier so the stores can arm alarms and notify.
configureChromePlatform();

// ENG-45 option B: the page realm has no SyncEngine of its own (MV3 page and service
// worker are separate JS module states), so store mutations here (hideQuote, addTask,
// etc.) relay to the background over chrome.runtime messaging instead — background.ts
// is the single sync owner and marks them dirty. Same base-URL dev flag as background.ts, but
// the page realm additionally requires the extension APIs to be present (see hasExtensionApis).
const syncApiBaseUrl = import.meta.env.VITE_SYNC_API_BASE_URL;
// The bridge relays mutations + control ops to the service worker over chrome.runtime and
// hydrates status from chrome.storage. Outside an extension page (e.g. the localhost dev
// server) those APIs are absent — wiring it there throws in the constructor and blanks the
// whole app, and there's no service worker to relay to anyway. chrome.storage.local is the
// decisive signal: a plain web page never has it.
const hasExtensionApis = typeof chrome !== 'undefined' && chrome.storage?.local !== undefined;
let syncController: SyncController | undefined;
let extraSections: SettingsSection[] | undefined;
let notionHost: NotionHost | undefined;
if (syncApiBaseUrl && hasExtensionApis) {
  configurePlatform({ syncSink: new ChromeRuntimeSyncSink() });
  // Task 11: the enable-sync UI's control seam, relaying to the SW's handleSyncControlMessage.
  syncController = new BridgeSyncController({
    toast: (message) => useToastStore.getState().warning(message),
    googleClientId: import.meta.env.VITE_GOOGLE_SYNC_CLIENT_ID,
  });
  // Notion rides the same Cuewise session as sync, so it is offered only where sync is.
  if (isNotionEnabled()) {
    notionHost = createChromeNotionHost(syncApiBaseUrl);
    extraSections = [createNotionSettingsSection(notionHost)];
  }
}
const inboxHosts: InboxSettingsHosts = {};
if (syncApiBaseUrl && hasExtensionApis) {
  inboxHosts.resend = createExtensionApiClient(syncApiBaseUrl);
}
if (hasExtensionApis && isGmailInboxEnabled() && hasGoogleOAuthClient()) {
  inboxHosts.gmail = createGmailInboxHost({ auth: createChromeGmailAuth() });
}
if (inboxHosts.resend !== undefined || inboxHosts.gmail !== undefined) {
  extraSections = [...(extraSections ?? []), createInboxSettingsSection(inboxHosts)];
}
offerInboxWidget(
  [
    ...(inboxHosts.gmail === undefined ? [] : [createGmailInboxSource(inboxHosts.gmail)]),
    ...(inboxHosts.resend === undefined ? [] : [createResendInboxSource(inboxHosts.resend)]),
  ],
  requestBackgroundInboxCheck
);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <PomodoroPipProvider>
      <App syncController={syncController} extraSections={extraSections} notionHost={notionHost} />
    </PomodoroPipProvider>
  </React.StrictMode>
);
