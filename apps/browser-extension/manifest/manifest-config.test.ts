import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from '../manifest.config';
import { FIREFOX_ADDON_ID, type TargetBrowser } from './target-browser';

const FULL_ENV = {
  VITE_SYNC_API_BASE_URL: 'https://sync.example',
  VITE_GOOGLE_OAUTH_CLIENT_ID: 'calendar-client',
  VITE_GOOGLE_SYNC_CLIENT_ID: 'sync-client',
  VITE_NOTION_CLIENT_ID: 'notion-client',
  VITE_EXTENSION_KEY: 'pinned-key',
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

  it('lets a Resend-flagged build ask for and reach the Resend API', async () => {
    const built = await buildManifest('chrome', 'production', { VITE_RESEND_INBOX: 'true' });

    expect(built.optional_host_permissions).toContain('https://api.resend.com/*');
    expect(connectSrc(built)).toContain('https://api.resend.com');
  });

  it('leaves the Resend API out of a build without the flag', async () => {
    const built = await buildManifest('chrome');

    expect(built.optional_host_permissions ?? []).not.toContain('https://api.resend.com/*');
    expect(connectSrc(built)).not.toContain('https://api.resend.com');
  });
});
