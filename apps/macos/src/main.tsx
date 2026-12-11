import type { NotionHost, ResendInboxHost, SyncController } from '@cuewise/app';
import {
  createResendInboxSource,
  inboxHoldUntil,
  isNotionEnabled,
  offerInboxWidget,
  PomodoroPipProvider,
  startInboxWatch,
  useToastStore,
} from '@cuewise/app';
import { handleReminderFire } from '@cuewise/app/reminder-notifications';
import { playStartSound } from '@cuewise/app/toolbar-overview';
import '@cuewise/app/styles.css';
import '@fontsource/newsreader/500.css';
import '@fontsource/newsreader/500-italic.css';
import {
  configurePlatform,
  getNotifier,
  type InboxSource,
  logger,
  NoopScheduler,
} from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { createSessionApiClient, SYNC_PULL_WAKE_ID } from '@cuewise/sync-client';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppWrapper } from './AppWrapper';
import { GlowOverlay } from './glow/GlowOverlay';
import { createTauriNotionHost, NOTION_RETURN_URI } from './notion/tauri-notion-host';
import { createTauriConsentWindow, RESEND_RETURN_URI } from './oauth/tauri-consent-window';
import { TauriNotifier, TauriScheduler, WebNotifier } from './platform';
import { installExternalLinks } from './platform/external-links';
import { openClickedNotification } from './platform/inbox-notification-click';
import { createTauriOAuthDriver } from './platform/oauth-driver';
import { initPosture } from './posture/posture-controller';
import { createDirectSyncController, GOOGLE_RETURN_URI } from './sync/direct-sync-controller';
import { startFocusSync } from './sync/focus-sync';
import { TrayStatusBridge } from './tray/TrayStatusBridge';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}
const root = ReactDOM.createRoot(rootElement);

// The glow windows (`glow.rs`) load this same bundle at `#glow` and must render
// ONLY the vignette — duplicating the wiring below would double-fire reminders.
if (window.location.hash === '#glow') {
  // Belt to glow-overlay.css's first-paint :target rule: force transparency via
  // inline styles too, for engines without :has() support.
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
  root.render(<GlowOverlay />);
} else {
  // Platform adapters for the Tauri webview (localStorage, native notifications,
  // Rust-backed scheduler); outside Tauri (browser/e2e) fall back to web + no-op.
  const inTauri = '__TAURI_INTERNALS__' in window;

  const scheduler = inTauri ? new TauriScheduler() : new NoopScheduler();
  const storage = new LocalStorageKeyValueStore();
  const tauriNotifier = inTauri ? new TauriNotifier() : null;

  configurePlatform({
    storage,
    notifier: tauriNotifier ?? new WebNotifier(),
    scheduler,
    // Same reason sync passes `fetchFn` below — the production CSP and API CORS both
    // block webview fetch to api.cuewise.app.
    httpFetch: inTauri ? tauriFetch : (url, init) => fetch(url, init),
  });

  // Only under Tauri: in a browser `target="_blank"` already works, and the shell plugin
  // is not there to call.
  if (inTauri) {
    installExternalLinks();
  }

  // The Rust core owns the timers; when one fires it emits `scheduler://fire` and
  // we deliver the reminder here (the webview stays alive behind the tray). This
  // mirrors the extension's service worker. No-op under NoopScheduler.
  scheduler.onFire(handleReminderFire);

  // Inbox polling waits for this, since only notifications sent after it report their clicks.
  const clickedInboxSources: InboxSource[] = [];
  const clicksHeard = (
    tauriNotifier?.listenForClicks((id) => openClickedNotification(id, clickedInboxSources)) ??
    Promise.resolve()
  ).then(
    () => undefined,
    (error: unknown) => logger.error('Could not listen for notification clicks', error)
  );

  // ENG-45 cloud sync: off by default. Set VITE_SYNC_API_BASE_URL locally (pointed at
  // `wrangler dev`, e.g. localhost:8787) to enable the Cloud Sync settings section and
  // resume/self-heal a session that was enabled some other way (e.g. devtools).
  const syncApiBaseUrl = import.meta.env.VITE_SYNC_API_BASE_URL;
  let syncController: SyncController | null = null;
  let notionHost: NotionHost | undefined;
  let resendHost: ResendInboxHost | undefined;
  if (syncApiBaseUrl) {
    // E4: construct the controller WITH the engine — DirectSyncController wires its own
    // trampoline callbacks into createSyncEngine, so it (not main.tsx) owns onStatus/etc.
    const { controller, engine: syncEngine } = createDirectSyncController({
      baseUrl: syncApiBaseUrl,
      keyStore: storage,
      scheduler,
      oauthDriver: createTauriOAuthDriver(GOOGLE_RETURN_URI),
      // Native HTTP inside Tauri — webview fetch is blocked by the production CSP + API CORS.
      fetchFn: inTauri ? tauriFetch : undefined,
      toast: (message) => useToastStore.getState().warning(message),
    });
    syncController = controller;
    scheduler.onFire((id) => {
      if (id === SYNC_PULL_WAKE_ID) {
        syncEngine
          .handlePullWake()
          .catch((error: unknown) => logger.error('Sync pull wake failed', error));
      }
    });
    syncEngine.start().catch((error) => {
      logger.error('Sync engine failed to start', error);
    });
    startFocusSync(controller);
    // Notion rides the same Cuewise session as sync, so it is offered only where sync is.
    if (isNotionEnabled()) {
      notionHost = createTauriNotionHost({
        baseUrl: syncApiBaseUrl,
        keyStore: storage,
        oauthDriver: createTauriOAuthDriver(NOTION_RETURN_URI),
        fetchFn: inTauri ? tauriFetch : undefined,
      });
    }
    resendHost = {
      api: createSessionApiClient({
        baseUrl: syncApiBaseUrl,
        keyStore: storage,
        fetchFn: inTauri ? tauriFetch : undefined,
      }),
      ...createTauriConsentWindow(
        RESEND_RETURN_URI,
        createTauriOAuthDriver(RESEND_RETURN_URI),
        'Resend'
      ),
    };
    // Window focus is the only presence signal the webview has.
    const resendSource = createResendInboxSource(resendHost.api);
    const watch = startInboxWatch({
      sources: [resendSource],
      scheduler,
      notifier: getNotifier(),
      isActive: () => document.hasFocus(),
      chime: async (sound) => playStartSound(sound),
      holdUntil: inboxHoldUntil,
    });
    offerInboxWidget([resendSource], () => watch.checkNow());
    const pollSoon = () => {
      watch
        .pollSoon()
        .catch((error: unknown) => logger.warn('Could not plan an inbox check', { error }));
    };
    window.addEventListener('focus', pollSoon);
    window.addEventListener('online', pollSoon);
    clickedInboxSources.push(resendSource);
    clicksHeard.then(pollSoon);
  }

  // Restore posture tracking if it was left on last session (macOS-only, opt-in).
  if (inTauri) {
    initPosture();
  }

  root.render(
    <React.StrictMode>
      <PomodoroPipProvider>
        {inTauri ? <TrayStatusBridge /> : null}
        <AppWrapper
          syncController={syncController}
          notionHost={notionHost}
          resendHost={resendHost}
        />
      </PomodoroPipProvider>
    </React.StrictMode>
  );
}
