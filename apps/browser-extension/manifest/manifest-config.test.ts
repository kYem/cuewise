import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from '../manifest.config';
import { FIREFOX_ADDON_ID, type TargetBrowser } from './target-browser';

const FULL_ENV = {
  VITE_SYNC_API_BASE_URL: 'https://sync.example',
  VITE_GOOGLE_OAUTH_CLIENT_ID: 'calendar-client',
  VITE_GOOGLE_SYNC_CLIENT_ID: 'sync-client',
  VITE_NOTION_CLIENT_ID: 'notion-client',
  VITE_EXTENSION_KEY: 'pinned-key',
  VITE_GMAIL_INBOX: '',
};

async function buildManifest(
  browser: TargetBrowser,
  mode = 'production',
  extraEnv: Record<string, string> = {}
) {
  vi.stubEnv('CUEWISE_BROWSER', browser);
  for (const [key, value] of Object.entries({ ...FULL_ENV, ...extraEnv })) {
    vi.stubEnv(key, value);
  }
  if (typeof manifest !== 'function') {
    throw new Error('manifest.config must export a manifest factory');
  }
  return manifest({ command: 'build', mode });
}

function connectSrc(built: { content_security_policy?: { extension_pages?: string } }) {
  const csp = built.content_security_policy?.extension_pages ?? '';
  return (csp.match(/connect-src ([^;]*)/)?.[1] ?? '').split(' ');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the built manifest', () => {
  it('keeps every sign-in and the dev key for Chrome', async () => {
    const built = await buildManifest('chrome');

    expect(built).toMatchObject({
      key: 'pinned-key',
      optional_permissions: ['identity'],
      oauth2: { client_id: 'calendar-client' },
      background: { service_worker: 'src/background.ts' },
    });
    expect(built).not.toHaveProperty('browser_specific_settings');
  });

  it('drops every sign-in and the dev key for Firefox', async () => {
    const built = await buildManifest('firefox');

    expect(built).not.toHaveProperty('key');
    expect(built).not.toHaveProperty('optional_permissions');
    expect(built).not.toHaveProperty('oauth2');
    expect(built).toMatchObject({
      background: { scripts: ['src/background.ts'] },
      browser_specific_settings: { gecko: { id: FIREFOX_ADDON_ID } },
    });
  });

  it('keeps an empty source out of the Firefox dev connect-src', async () => {
    const sources = connectSrc(await buildManifest('firefox', 'development'));

    expect(sources).not.toContain('');
    expect(sources).not.toContain('https://sync.example');
  });

  it('asks for idle detection and offscreen audio on a sync build', async () => {
    const built = await buildManifest('chrome');

    expect(built.permissions).toEqual(expect.arrayContaining(['idle', 'offscreen']));
  });

  it('leaves idle detection out of a build without sync', async () => {
    const built = await buildManifest('chrome', 'production', { VITE_SYNC_API_BASE_URL: '' });

    expect(built.permissions).not.toContain('idle');
  });

  it('asks for idle detection on a Gmail build without sync', async () => {
    const built = await buildManifest('chrome', 'production', {
      VITE_SYNC_API_BASE_URL: '',
      VITE_GMAIL_INBOX: 'true',
    });

    expect(built.permissions).toContain('idle');
  });

  it('lets a Gmail-flagged Chrome build reach the Gmail API', async () => {
    const built = await buildManifest('chrome', 'production', { VITE_GMAIL_INBOX: 'true' });

    expect(built.optional_host_permissions).toContain('https://gmail.googleapis.com/*');
    expect(connectSrc(built)).toContain('https://gmail.googleapis.com');
  });

  it('declares only the Calendar scope on a Chrome build without Gmail', async () => {
    const built = await buildManifest('chrome');

    expect(built.oauth2?.scopes).toEqual(['https://www.googleapis.com/auth/calendar.readonly']);
  });

  it('declares the Gmail scope beside Calendar on a Gmail-flagged Chrome build', async () => {
    const built = await buildManifest('chrome', 'production', { VITE_GMAIL_INBOX: 'true' });

    expect(built.oauth2?.scopes).toEqual([
      'https://www.googleapis.com/auth/calendar.readonly',
      'https://www.googleapis.com/auth/gmail.metadata',
    ]);
  });

  it('keeps the Gmail API out of a Gmail-flagged Firefox build', async () => {
    const built = await buildManifest('firefox', 'production', { VITE_GMAIL_INBOX: 'true' });

    expect(built.optional_host_permissions ?? []).not.toContain('https://gmail.googleapis.com/*');
    expect(connectSrc(built)).not.toContain('https://gmail.googleapis.com');
  });
});
