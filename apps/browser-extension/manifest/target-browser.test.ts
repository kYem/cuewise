import { describe, expect, it } from 'vitest';
import {
  buildEnvFor,
  EXTENSION_NAME,
  envDefines,
  FIREFOX_ADDON_ID,
  oauthBuildWarnings,
  oauthFeatures,
  TARGETS,
  targetBrowser,
} from './target-browser';

const AMO_NAME_LIMIT = 45;

const FULL_ENV = {
  VITE_SYNC_API_BASE_URL: 'https://api.cuewise.app',
  VITE_GOOGLE_OAUTH_CLIENT_ID: 'calendar-client',
  VITE_GOOGLE_SYNC_CLIENT_ID: 'sync-client',
  VITE_NOTION_CLIENT_ID: 'notion-client',
  VITE_EXTENSION_KEY: 'pinned-key',
  VITE_PLAYER_ORIGIN: 'http://localhost:4321',
};

it('names the extension within the AMO limit', () => {
  expect(EXTENSION_NAME.length).toBeLessThanOrEqual(AMO_NAME_LIMIT);
});

describe('targetBrowser', () => {
  it.each([undefined, '', 'chrome'])('reads %j as Chrome', (value) => {
    expect(targetBrowser(value)).toBe('chrome');
  });

  it('reads firefox', () => {
    expect(targetBrowser('firefox')).toBe('firefox');
  });

  it('rejects any other browser', () => {
    expect(() => targetBrowser('safari')).toThrow('CUEWISE_BROWSER');
  });
});

describe('the Chrome target', () => {
  it('keeps the service worker, dist and no extra manifest keys', () => {
    expect(TARGETS.chrome).toMatchObject({
      outDir: 'dist',
      background: { service_worker: 'src/background.ts', type: 'module' },
      manifestExtras: {},
    });
  });

  it('keeps the build env as it is', () => {
    expect(buildEnvFor('chrome', FULL_ENV)).toEqual(FULL_ENV);
    expect(envDefines('chrome')).toEqual({});
  });
});

describe('the Firefox target', () => {
  it('runs the background as an event page script in its own directory', () => {
    expect(TARGETS.firefox).toMatchObject({
      outDir: 'dist-firefox',
      background: { scripts: ['src/background.ts'], type: 'module' },
    });
  });

  it('pins the add-on id', () => {
    expect(TARGETS.firefox.manifestExtras).toMatchObject({
      browser_specific_settings: { gecko: { id: FIREFOX_ADDON_ID } },
    });
  });

  it('turns off every sign-in and drops the Chrome extension key', () => {
    const env = buildEnvFor('firefox', FULL_ENV);

    expect(oauthFeatures(env)).toEqual({
      sync: false,
      calendar: false,
      googleSync: false,
      notion: false,
      gmail: false,
    });
    expect(env.VITE_EXTENSION_KEY).toBe('');
    expect(env.VITE_PLAYER_ORIGIN).toBe(FULL_ENV.VITE_PLAYER_ORIGIN);
  });

  it('blanks the same keys in the bundles', () => {
    expect(envDefines('firefox')).toEqual(
      Object.fromEntries(TARGETS.firefox.blankedEnv.map((key) => [`import.meta.env.${key}`, '""']))
    );
    expect(envDefines('firefox')).toHaveProperty(['import.meta.env.VITE_SYNC_API_BASE_URL'], '""');
  });
});

describe('oauthFeatures', () => {
  it('turns on every provisioned sign-in', () => {
    expect(oauthFeatures(FULL_ENV)).toEqual({
      sync: true,
      calendar: true,
      googleSync: true,
      notion: true,
      gmail: false,
    });
  });

  it('needs the sync base URL for Google sync and Notion', () => {
    expect(oauthFeatures({ ...FULL_ENV, VITE_SYNC_API_BASE_URL: '' })).toEqual({
      sync: false,
      calendar: true,
      googleSync: false,
      notion: false,
      gmail: false,
    });
  });

  it('turns on Gmail only when its flag and the Google client id are set', () => {
    expect(oauthFeatures({ ...FULL_ENV, VITE_GMAIL_INBOX: 'true' }).gmail).toBe(true);
    expect(
      oauthFeatures({ ...FULL_ENV, VITE_GMAIL_INBOX: 'true', VITE_GOOGLE_OAUTH_CLIENT_ID: '' })
        .gmail
    ).toBe(false);
  });

  it.each([
    ['calendar', 'VITE_GOOGLE_OAUTH_CLIENT_ID'],
    ['googleSync', 'VITE_GOOGLE_SYNC_CLIENT_ID'],
    ['notion', 'VITE_NOTION_CLIENT_ID'],
  ] as const)('treats a blank %s client id as unset', (feature, key) => {
    expect(oauthFeatures({ ...FULL_ENV, [key]: '  ' })[feature]).toBe(false);
  });
});

describe('oauthBuildWarnings', () => {
  it('warns when the Gmail flag is on without the Google client id', () => {
    expect(
      oauthBuildWarnings({ ...FULL_ENV, VITE_GMAIL_INBOX: 'true', VITE_GOOGLE_OAUTH_CLIENT_ID: '' })
    ).toHaveLength(1);
  });

  it('stays quiet when Gmail can be built', () => {
    expect(oauthBuildWarnings({ ...FULL_ENV, VITE_GMAIL_INBOX: 'true' })).toEqual([]);
  });

  it('stays quiet for a Firefox build, which drops Gmail on purpose', () => {
    expect(
      oauthBuildWarnings(buildEnvFor('firefox', { ...FULL_ENV, VITE_GMAIL_INBOX: 'true' }))
    ).toEqual([]);
  });
});
