import type { ManifestV3Export } from '@crxjs/vite-plugin';

type Manifest = Extract<Awaited<ManifestV3Export>, { manifest_version: number }>;

export type TargetBrowser = 'chrome' | 'firefox';

/** Permanent: AMO binds the listing to it, and Firefox derives the OAuth redirect URL from it. */
export const FIREFOX_ADDON_ID = 'cuewise@cuewise.app';

/** Keyword-rich, since CWS search indexes it, but AMO rejects a name over 45 characters. */
export const EXTENSION_NAME = 'Cuewise: New Tab Quotes, Goals & Pomodoro';

const BACKGROUND_ENTRY = 'src/background.ts';

const OAUTH_ENV_KEYS = [
  'VITE_SYNC_API_BASE_URL',
  'VITE_GOOGLE_OAUTH_CLIENT_ID',
  'VITE_GOOGLE_SYNC_CLIENT_ID',
  'VITE_NOTION_CLIENT_ID',
  'VITE_GMAIL_INBOX',
] as const;

type OAuthEnvKey = (typeof OAUTH_ENV_KEYS)[number];
type BlankableEnvKey = OAuthEnvKey | 'VITE_EXTENSION_KEY';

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

export const TARGETS = {
  chrome: {
    outDir: 'dist',
    background: { service_worker: BACKGROUND_ENTRY, type: 'module' as const },
    manifestExtras: {},
    blankedEnv: [],
  },
  firefox: {
    outDir: 'dist-firefox',
    // Firefox runs MV3 background scripts as an event page; it has no background service worker.
    background: { scripts: [BACKGROUND_ENTRY], type: 'module' as const },
    manifestExtras: {
      browser_specific_settings: {
        gecko: {
          id: FIREFOX_ADDON_ID,
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none' as const] },
        },
      },
    },
    // Firefox has no getAuthToken, and neither Google nor the Cuewise API allowlists its
    // getRedirectURL, so its builds drop every sign-in along with the local dev extension key.
    blankedEnv: [...OAUTH_ENV_KEYS, 'VITE_EXTENSION_KEY'],
  },
} satisfies Record<
  TargetBrowser,
  {
    outDir: string;
    background: Manifest['background'];
    manifestExtras: Pick<Manifest, 'browser_specific_settings'>;
    blankedEnv: readonly BlankableEnvKey[];
  }
>;

type BuildEnv = Record<string, string | undefined>;

/** The build env as the target browser sees it, for the manifest. */
export function buildEnvFor(browser: TargetBrowser, env: BuildEnv): BuildEnv {
  const blanked = TARGETS[browser].blankedEnv.map((key) => [key, '']);
  return { ...env, ...Object.fromEntries(blanked) };
}

/** The same blanking for the page and worker bundles, as Vite defines. */
export function envDefines(browser: TargetBrowser): Record<string, string> {
  return Object.fromEntries(
    TARGETS[browser].blankedEnv.map((key) => [`import.meta.env.${key}`, '""'])
  );
}

function isSet(value: string | undefined): boolean {
  return (value ?? '').trim() !== '';
}

/** Sync and Notion also need the sync base URL, or `identity` would be a dead permission. */
export function oauthFeatures(env: Partial<Record<OAuthEnvKey, string>>) {
  const sync = isSet(env.VITE_SYNC_API_BASE_URL);
  return {
    sync,
    calendar: isSet(env.VITE_GOOGLE_OAUTH_CLIENT_ID),
    googleSync: sync && isSet(env.VITE_GOOGLE_SYNC_CLIENT_ID),
    notion: sync && isSet(env.VITE_NOTION_CLIENT_ID),
    gmail: isSet(env.VITE_GOOGLE_OAUTH_CLIENT_ID) && env.VITE_GMAIL_INBOX === 'true',
  };
}

/** A flag that asks for Gmail but builds without it, which otherwise only shows as a missing button. */
export function oauthBuildWarnings(env: Partial<Record<OAuthEnvKey, string>>): string[] {
  if (env.VITE_GMAIL_INBOX === 'true' && !isSet(env.VITE_GOOGLE_OAUTH_CLIENT_ID)) {
    return [
      'VITE_GMAIL_INBOX is on but VITE_GOOGLE_OAUTH_CLIENT_ID is empty, so this build has no Gmail inbox. Is apps/browser-extension/.env missing?',
    ];
  }
  return [];
}
