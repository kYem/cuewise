export type TargetBrowser = 'chrome' | 'firefox';

/** Permanent: AMO binds the listing to it, and Firefox derives the OAuth redirect URL from it. */
export const FIREFOX_ADDON_ID = 'cuewise@cuewise.app';

const BACKGROUND_ENTRY = 'src/background.ts';

/** The browser a build targets, from CUEWISE_BROWSER; unset means Chrome. */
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

/** Their OAuth return URLs are allowlisted for chromiumapp.org only, so Firefox builds leave them unset. */
const CHROME_ONLY_OAUTH_ENV = ['VITE_GOOGLE_SYNC_CLIENT_ID', 'VITE_NOTION_CLIENT_ID'] as const;

export function oauthEnvDefines(browser: TargetBrowser): Record<string, string> {
  if (browser === 'chrome') {
    return {};
  }
  return Object.fromEntries(CHROME_ONLY_OAUTH_ENV.map((key) => [`import.meta.env.${key}`, '""']));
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

/** Manifest keys only Firefox reads; empty for Chrome so its manifest is unchanged. */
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
