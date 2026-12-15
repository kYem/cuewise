import { defineManifest } from '@crxjs/vite-plugin';
import { loadEnv } from 'vite';
import { devHostPermissions } from './manifest/dev-host-permissions';
import {
  buildEnvFor,
  EXTENSION_NAME,
  oauthBuildWarnings,
  oauthFeatures,
  TARGETS,
  targetBrowser,
} from './manifest/target-browser';
import pkg from './package.json';

// crxjs evaluates the manifest several times per build.
const shownWarnings = new Set<string>();

export default defineManifest(async (env) => {
  const browser = targetBrowser();
  const viteEnv = buildEnvFor(browser, loadEnv(env.mode, process.cwd(), ''));
  const oauthClientId = viteEnv.VITE_GOOGLE_OAUTH_CLIENT_ID ?? '';
  const {
    sync: syncEnabled,
    calendar: calendarEnabled,
    googleSync: googleSyncEnabled,
    notion: notionEnabled,
    gmail: gmailEnabled,
  } = oauthFeatures(viteEnv);
  for (const warning of oauthBuildWarnings(viteEnv)) {
    if (!shownWarnings.has(warning)) {
      shownWarnings.add(warning);
      console.warn(`\n⚠ ${warning}\n`);
    }
  }

  // Local unpacked builds only: pins the Web Store ID for chrome.identity; release leaves it unset.
  const extensionKey = viteEnv.VITE_EXTENSION_KEY ?? '';

  // Local player override for ENG-48 CSP verification (see apps/macos/README.md).
  // Empty by default, so production frame-src is exactly 'self' https://cuewise.app.
  const playerOrigin = viteEnv.VITE_PLAYER_ORIGIN ?? '';

  // Unsplash CDN for focus mode background images
  // Cuewise API for dynamic content loading and YouTube proxy page
  const hostPermissions: string[] = ['https://images.unsplash.com/*', 'https://*.cuewise.app/*'];

  if (env.mode !== 'production') {
    hostPermissions.push(...devHostPermissions(viteEnv.VITE_SYNC_API_BASE_URL ?? ''));
  }

  // contextMenus/activeTab/scripting carry no install warning, so an update neither re-prompts nor
  // disables the extension. activeTab reaches only the tab the user just acted on.
  const permissions: string[] = [
    'storage',
    'notifications',
    'alarms',
    'contextMenus',
    'activeTab',
    'scripting',
  ];
  // The inbox poll slows down while the user is away and chimes from an offscreen page; neither
  // permission has an install warning.
  if (syncEnabled || gmailEnabled) {
    permissions.push('idle', 'offscreen');
  }

  // Calendar is opt-in: `identity` + the Google API hosts (Calendar API +
  // oauth2 token revoke) are declared optional and requested at runtime from the
  // Connect button (see google-calendar.ts), so users who never enable the
  // calendar grant nothing Google-related at install. connect-src below adds
  // these hosts only on calendar-provisioned builds — CSP is fixed per build, not
  // per user, but it isn't itself a user-facing grant.
  const optionalPermissions: string[] = [];
  const optionalHostPermissions: string[] = [];
  const identityNeeded = calendarEnabled || googleSyncEnabled || notionEnabled || gmailEnabled;
  if (identityNeeded) {
    optionalPermissions.push('identity');
  }
  if (calendarEnabled) {
    optionalHostPermissions.push('https://www.googleapis.com/*', 'https://oauth2.googleapis.com/*');
  }
  if (gmailEnabled) {
    optionalHostPermissions.push('https://gmail.googleapis.com/*');
  }

  // connect-src: scope fetch/XHR to the hosts we call (YouTube oEmbed, Cuewise
  // API/proxy, Unsplash) instead of a wildcard. Calendar (googleapis/oauth2) and
  // the dev HMR socket are added conditionally.
  const connectSrc = [
    "'self'",
    'https://images.unsplash.com',
    'https://*.cuewise.app',
    'https://www.youtube.com',
  ];
  if (calendarEnabled) {
    connectSrc.push('https://www.googleapis.com', 'https://oauth2.googleapis.com');
  }
  if (gmailEnabled) {
    connectSrc.push('https://gmail.googleapis.com');
  }
  if (env.mode !== 'production') {
    connectSrc.push('http://localhost:5173', 'ws://localhost:5173');
    // ENG-45 cloud sync, dev-only: the wrangler-dev cloud-sync API (see
    // VITE_SYNC_API_BASE_URL in src/vite-env.d.ts). Never added to a production build.
    connectSrc.push(viteEnv.VITE_SYNC_API_BASE_URL || 'http://localhost:8787');
  }

  // frame-src: the player iframe's origin, extended only when VITE_PLAYER_ORIGIN
  // is set — must match the youtube-player.ts PLAYER_ORIGIN override.
  const frameSrc = ["'self'", 'https://cuewise.app'];
  if (playerOrigin) {
    frameSrc.push(playerOrigin);
  }

  return {
    manifest_version: 3,
    ...(extensionKey ? { key: extensionKey } : {}),
    name: EXTENSION_NAME,
    short_name: 'Cuewise',
    version: pkg.version,
    // Keep keyword-rich: CWS search indexes the summary.
    description:
      'Beautiful new tab with motivational quotes, goals, Pomodoro timer, insights & optional encrypted sync. Free and private.',
    icons: {
      16: 'icons/icon-16.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
    permissions,
    host_permissions: hostPermissions,
    ...(identityNeeded
      ? {
          optional_permissions: optionalPermissions,
          ...(optionalHostPermissions.length > 0
            ? { optional_host_permissions: optionalHostPermissions }
            : {}),
        }
      : {}),
    ...(calendarEnabled
      ? {
          oauth2: {
            client_id: oauthClientId,
            scopes: [
              'https://www.googleapis.com/auth/calendar.readonly',
              ...(gmailEnabled ? ['https://www.googleapis.com/auth/gmail.metadata'] : []),
            ],
          },
        }
      : {}),
    chrome_url_overrides: {
      newtab: 'index.html',
    },
    action: {
      default_title: 'Cuewise',
      default_popup: 'popup.html',
    },
    commands: {
      _execute_action: {
        suggested_key: { default: 'Alt+Shift+C' },
        description: 'Save selection to Cuewise',
      },
    },
    background: TARGETS[browser].background,
    ...TARGETS[browser].manifestExtras,
    // CSP: scoped connect-src (was a wildcard); proxy-page iframe + Google Fonts.
    content_security_policy: {
      extension_pages: `frame-src ${frameSrc.join(' ')}; default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src ${connectSrc.join(' ')}; img-src * data: blob:;`,
    },
  };
});
