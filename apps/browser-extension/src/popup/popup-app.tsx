import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/newsreader/500.css';
import '@cuewise/app/styles.css';
import { useSettingsStore } from '@cuewise/app/settings-store';
import { offerInboxWidget } from '@cuewise/app/toolbar-overview';
import { configurePlatform, logger } from '@cuewise/shared';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { extensionInboxSources } from '../inbox/extension-inbox-sources';
import { requestBackgroundInboxCheck } from '../inbox/inbox-check-message';
import { initializeLogger } from '../lib/logger-config';
import { configureChromePlatform } from '../platform';
import { ChromeRuntimeSyncSink } from '../sync/chrome-runtime-sync-sink';
import { PopupRoot } from './PopupRoot';

initializeLogger();
configureChromePlatform();
// Reminder answers here relay to the worker, the sync owner, as the new tab's do.
if (import.meta.env.VITE_SYNC_API_BASE_URL) {
  configurePlatform({ syncSink: new ChromeRuntimeSyncSink() });
}
offerInboxWidget(extensionInboxSources(), requestBackgroundInboxCheck);
// Store installs carry an update_url; a build loaded unpacked has none.
const isUnpacked = chrome.runtime.getManifest().update_url === undefined;

// Read-only: initialize applies the user's theme, colour theme and density to this document.
useSettingsStore
  .getState()
  .initialize()
  .catch((error: unknown) => logger.error('Could not load settings in the popup', { error }));

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <PopupRoot
      localBuild={
        isUnpacked ? { reload: () => chrome.runtime.reload(), label: __BUILD_LABEL__ } : undefined
      }
    />
  </React.StrictMode>
);
