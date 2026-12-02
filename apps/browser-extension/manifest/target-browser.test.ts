import { describe, expect, it } from 'vitest';
import {
  backgroundFor,
  browserSpecificSettings,
  EXTENSION_NAME,
  extensionKeyFor,
  FIREFOX_ADDON_ID,
  oauthEnvDefines,
  oauthFeatures,
  outDirFor,
  targetBrowser,
} from './target-browser';

const AMO_NAME_LIMIT = 45;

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

describe('the Chrome manifest', () => {
  it('keeps the service worker', () => {
    expect(backgroundFor('chrome')).toEqual({
      service_worker: 'src/background.ts',
      type: 'module',
    });
  });

  it('carries no Firefox settings', () => {
    expect(browserSpecificSettings('chrome')).toEqual({});
  });

  it('builds into dist', () => {
    expect(outDirFor('chrome')).toBe('dist');
  });

  it('pins the local extension key', () => {
    expect(extensionKeyFor('chrome', { VITE_EXTENSION_KEY: 'pinned-key' })).toBe('pinned-key');
  });

  it('keeps the sync base URL', () => {
    expect(oauthEnvDefines('chrome')).toEqual({});
  });
});

describe('the Firefox manifest', () => {
  it('runs the background as an event page script', () => {
    expect(backgroundFor('firefox')).toEqual({ scripts: ['src/background.ts'], type: 'module' });
  });

  it('pins the add-on id', () => {
    expect(browserSpecificSettings('firefox')).toMatchObject({
      browser_specific_settings: { gecko: { id: FIREFOX_ADDON_ID } },
    });
  });

  it('builds into its own directory', () => {
    expect(outDirFor('firefox')).toBe('dist-firefox');
  });

  it('never carries the Chrome extension key', () => {
    expect(extensionKeyFor('firefox', { VITE_EXTENSION_KEY: 'pinned-key' })).toBe('');
  });

  it('blanks the sync base URL', () => {
    expect(oauthEnvDefines('firefox')).toEqual({ 'import.meta.env.VITE_SYNC_API_BASE_URL': '""' });
  });
});

const FULL_ENV = {
  VITE_SYNC_API_BASE_URL: 'https://api.cuewise.app',
  VITE_GOOGLE_OAUTH_CLIENT_ID: 'calendar-client',
  VITE_GOOGLE_SYNC_CLIENT_ID: 'sync-client',
  VITE_NOTION_CLIENT_ID: 'notion-client',
};

describe('oauthFeatures', () => {
  it('turns on every provisioned sign-in for Chrome', () => {
    expect(oauthFeatures('chrome', FULL_ENV)).toEqual({
      calendar: true,
      googleSync: true,
      notion: true,
    });
  });

  it('turns off every sign-in for Firefox', () => {
    expect(oauthFeatures('firefox', FULL_ENV)).toEqual({
      calendar: false,
      googleSync: false,
      notion: false,
    });
  });

  it('needs the sync base URL for Google sync and Notion', () => {
    expect(oauthFeatures('chrome', { ...FULL_ENV, VITE_SYNC_API_BASE_URL: '' })).toEqual({
      calendar: true,
      googleSync: false,
      notion: false,
    });
  });

  it.each([
    ['calendar', 'VITE_GOOGLE_OAUTH_CLIENT_ID'],
    ['googleSync', 'VITE_GOOGLE_SYNC_CLIENT_ID'],
    ['notion', 'VITE_NOTION_CLIENT_ID'],
  ] as const)('treats a blank %s client id as unset', (feature, key) => {
    expect(oauthFeatures('chrome', { ...FULL_ENV, [key]: '  ' })[feature]).toBe(false);
  });
});
