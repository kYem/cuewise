export type TargetBrowser = 'chrome' | 'firefox';

/** Permanent: AMO binds the listing to it, and Firefox derives the OAuth redirect URL from it. */
export const FIREFOX_ADDON_ID = 'cuewise@cuewise.app';

const BACKGROUND_ENTRY = 'src/background.ts';

export function targetBrowser(
  value: string | undefined = process.env.CUEWISE_BROWSER
): TargetBrowser {
  if (value === undefined || value === '' || value === 'chrome') {
    return 'chrome';
  }
  if (value === 'firefox') {
    return 'firefox';
  }
  throw new Error(`CUEWISE_BROWSER must be "chrome" or "firefox", got "${value}"`);
}

/** One name for every store; AMO rejects one over 45 characters. */
export const EXTENSION_NAME = 'Cuewise: New Tab Quotes, Goals & Pomodoro';

type BuildEnv = Record<string, string | undefined>;

function isSet(value: string | undefined): boolean {
  return (value ?? '').trim() !== '';
}

/**
 * Firefox has no getAuthToken, and neither Google nor the Cuewise API allowlists its getRedirectURL.
 * Sync and Notion also need the sync base URL, or `identity` would be a dead permission.
 */
export function oauthFeatures(browser: TargetBrowser, env: BuildEnv) {
  const chrome = browser === 'chrome';
  const sync = chrome && isSet(env.VITE_SYNC_API_BASE_URL);
  return {
    calendar: chrome && isSet(env.VITE_GOOGLE_OAUTH_CLIENT_ID),
    googleSync: sync && isSet(env.VITE_GOOGLE_SYNC_CLIENT_ID),
    notion: sync && isSet(env.VITE_NOTION_CLIENT_ID),
  };
}

/** Pins an unpacked Chrome build to the Web Store ID for dev OAuth; release builds must leave it unset. */
export function extensionKeyFor(browser: TargetBrowser, env: BuildEnv): string {
  return browser === 'chrome' ? (env.VITE_EXTENSION_KEY ?? '') : '';
}

/** Blanks the sync base URL in Firefox builds, which turns off sync and Notion in the page and worker. */
export function oauthEnvDefines(browser: TargetBrowser): Record<string, string> {
  if (browser === 'chrome') {
    return {};
  }
  return { 'import.meta.env.VITE_SYNC_API_BASE_URL': '""' };
}

export function outDirFor(browser: TargetBrowser): string {
  return browser === 'firefox' ? 'dist-firefox' : 'dist';
}

/** Firefox runs MV3 background scripts as an event page; it has no background service worker. */
export function backgroundFor(browser: TargetBrowser) {
  if (browser === 'firefox') {
    return { scripts: [BACKGROUND_ENTRY], type: 'module' as const };
  }
  return { service_worker: BACKGROUND_ENTRY, type: 'module' as const };
}

export function browserSpecificSettings(browser: TargetBrowser) {
  if (browser !== 'firefox') {
    return {};
  }
  return {
    browser_specific_settings: {
      gecko: {
        id: FIREFOX_ADDON_ID,
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
    },
  };
}
