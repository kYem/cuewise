import { logger } from '@cuewise/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

const tauriFetchMock = vi.fn<typeof fetch>();
vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: (input: RequestInfo | URL, init?: RequestInit) => tauriFetchMock(input, init),
}));

import { createTauriGmailHost, gmailFetch } from './tauri-gmail-host';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Gmail host on the Mac', () => {
  it('turns a failed plugin-http request into the TypeError the shared host reads as offline', async () => {
    tauriFetchMock.mockRejectedValue('error sending request');

    const request = gmailFetch('https://oauth2.googleapis.com/token');

    await expect(request).rejects.toBeInstanceOf(TypeError);
    await expect(request).rejects.toHaveProperty('cause', 'error sending request');
  });

  it('logs and offers no Gmail when the flag is on but the build has no Google client', () => {
    vi.stubEnv('VITE_GMAIL_INBOX', 'true');
    vi.stubEnv('VITE_GOOGLE_DESKTOP_CLIENT_ID', '');
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});

    expect(createTauriGmailHost()).toBeUndefined();
    expect(error).toHaveBeenCalledOnce();
  });

  it('logs and offers no Gmail when the build has no Google client secret', () => {
    vi.stubEnv('VITE_GMAIL_INBOX', 'true');
    vi.stubEnv('VITE_GOOGLE_DESKTOP_CLIENT_ID', 'client-1.apps.googleusercontent.com');
    vi.stubEnv('VITE_GOOGLE_DESKTOP_CLIENT_SECRET', '');
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});

    expect(createTauriGmailHost()).toBeUndefined();
    expect(error).toHaveBeenCalledOnce();
  });

  it('offers Gmail when the build has the flag and a Google client', () => {
    vi.stubEnv('VITE_GMAIL_INBOX', 'true');
    vi.stubEnv('VITE_GOOGLE_DESKTOP_CLIENT_ID', 'client-1.apps.googleusercontent.com');
    vi.stubEnv('VITE_GOOGLE_DESKTOP_CLIENT_SECRET', 'desktop-secret');

    expect(createTauriGmailHost()).toBeDefined();
  });

  it('offers no Gmail, quietly, when the flag is off', () => {
    vi.stubEnv('VITE_GMAIL_INBOX', '');
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});

    expect(createTauriGmailHost()).toBeUndefined();
    expect(error).not.toHaveBeenCalled();
  });
});
