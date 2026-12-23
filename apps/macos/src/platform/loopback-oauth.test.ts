import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ invoke: (command: string) => invokeMock(command) }));
vi.mock('@tauri-apps/plugin-shell', () => ({ open: (url: string) => openMock(url) }));

import { invokeMock, loopbackCommands, openMock } from './__fixtures__/loopback-oauth.fixtures';
import { createTauriLoopbackOAuth } from './loopback-oauth';
import { OAuthCancelledError } from './oauth-driver';

beforeEach(() => {
  invokeMock.mockReset();
  openMock.mockReset().mockResolvedValue(undefined);
});

describe('loopback OAuth', () => {
  it('opens the start URL for the bound port and resolves the callback query', async () => {
    loopbackCommands(async () => 'state=s1&code=c1');

    const query = await createTauriLoopbackOAuth().authorize(
      (uri) => `https://idp.test/?r=${uri}`,
      new AbortController().signal
    );

    expect(openMock).toHaveBeenCalledWith('https://idp.test/?r=http://127.0.0.1:52100');
    expect(query.get('code')).toBe('c1');
  });

  it('reports a cancelled wait as cancelled', async () => {
    loopbackCommands(async () => {
      throw { kind: 'loopback_cancelled', message: 'sign-in was cancelled' };
    });

    await expect(
      createTauriLoopbackOAuth().authorize(() => 'https://idp.test/', new AbortController().signal)
    ).rejects.toBeInstanceOf(OAuthCancelledError);
  });

  it('reports a wait that timed out as cancelled', async () => {
    loopbackCommands(async () => {
      throw { kind: 'loopback_timed_out', message: 'sign-in did not come back' };
    });

    await expect(
      createTauriLoopbackOAuth().authorize(() => 'https://idp.test/', new AbortController().signal)
    ).rejects.toBeInstanceOf(OAuthCancelledError);
  });

  it('closes the port and rethrows when the browser fails to open', async () => {
    let release: (error: unknown) => void = () => {};
    invokeMock.mockImplementation(async (command) => {
      if (command === 'oauth_loopback_listen') {
        return 52100;
      }
      if (command === 'oauth_loopback_cancel') {
        release({ kind: 'loopback_cancelled', message: 'sign-in was cancelled' });
        return undefined;
      }
      return new Promise((_, reject) => (release = reject));
    });
    openMock.mockRejectedValue(new Error('no browser'));

    await expect(
      createTauriLoopbackOAuth().authorize(() => 'https://idp.test/', new AbortController().signal)
    ).rejects.toThrow('no browser');
    expect(invokeMock).toHaveBeenCalledWith('oauth_loopback_cancel');
  });

  it('reports a listener failure as a failure, not a cancel', async () => {
    loopbackCommands(async () => {
      throw { kind: 'loopback', message: 'connection reset' };
    });

    const flow = createTauriLoopbackOAuth().authorize(
      () => 'https://idp.test/',
      new AbortController().signal
    );

    await expect(flow).rejects.toThrow('Google sign-in did not come back');
    await expect(flow).rejects.not.toBeInstanceOf(OAuthCancelledError);
  });

  it('never opens the browser when cancelled while the port binds', async () => {
    let bound: (port: number) => void = () => {};
    loopbackCommands(
      () => new Promise(() => {}),
      () => new Promise((resolve) => (bound = resolve))
    );
    const attempt = new AbortController();
    const flow = createTauriLoopbackOAuth().authorize(() => 'https://idp.test/', attempt.signal);

    attempt.abort();
    bound(52100);

    await expect(flow).rejects.toBeInstanceOf(OAuthCancelledError);
    expect(openMock).not.toHaveBeenCalled();
    expect(invokeMock).toHaveBeenCalledWith('oauth_loopback_cancel');
  });
});
