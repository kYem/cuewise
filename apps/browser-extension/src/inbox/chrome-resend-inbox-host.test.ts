import { logger } from '@cuewise/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resendEmail, resendFetch } from './__fixtures__/inbox-watcher.fixtures';
import { createChromeResendInboxHost } from './chrome-resend-inbox-host';
import { readInboxWatchState, readResendInbox, saveResendInbox } from './resend-inbox-store';

const permissions = { request: vi.fn((): Promise<boolean> => Promise.resolve(true)) };

beforeEach(async () => {
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
  permissions.request.mockReset().mockResolvedValue(true);
  (chrome as unknown as { permissions: typeof permissions }).permissions = permissions;
  await chrome.storage.local.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createChromeResendInboxHost', () => {
  it('stores a key Resend accepts, with the current inbox as already seen', async () => {
    vi.stubGlobal('fetch', resendFetch(200, { data: [resendEmail('em_1')] }));

    expect(await createChromeResendInboxHost().connect('re_key')).toBe('connected');
    expect(await readResendInbox()).toEqual({ apiKey: 're_key', rejected: false });
    expect((await readInboxWatchState())?.seen).toEqual(['em_1']);
  });

  it('asks for the Resend host permission before calling Resend', async () => {
    const fetchFn = resendFetch(200, { data: [] });
    vi.stubGlobal('fetch', fetchFn);

    await createChromeResendInboxHost().connect('re_key');

    expect(permissions.request).toHaveBeenCalledWith({ origins: ['https://api.resend.com/*'] });
    expect(permissions.request.mock.invocationCallOrder[0]).toBeLessThan(
      fetchFn.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('stores nothing when the permission is refused', async () => {
    permissions.request.mockResolvedValue(false);

    expect(await createChromeResendInboxHost().connect('re_key')).toBe('permission_denied');
    expect(await readResendInbox()).toBeUndefined();
  });

  it('stores nothing when Resend refuses the key', async () => {
    vi.stubGlobal('fetch', resendFetch(401, { name: 'invalid_api_key' }));

    expect(await createChromeResendInboxHost().connect('re_bad')).toBe('invalid_key');
    expect(await readResendInbox()).toBeUndefined();
  });

  it('reports an unreachable Resend without storing the key', async () => {
    vi.stubGlobal('fetch', resendFetch(503, 'down'));

    expect(await createChromeResendInboxHost().connect('re_key')).toBe('unreachable');
    expect(await readResendInbox()).toBeUndefined();
  });

  it('forgets the key and what it had seen on disconnect', async () => {
    await saveResendInbox('re_key', []);

    await createChromeResendInboxHost().disconnect();

    expect(await createChromeResendInboxHost().status()).toBe('disconnected');
    expect(await readInboxWatchState()).toBeUndefined();
  });
});
