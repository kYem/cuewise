import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn<(command: string) => Promise<unknown>>();
const openMock = vi.fn<(url: string) => Promise<void>>();

vi.mock('@tauri-apps/api/core', () => ({ invoke: (command: string) => invokeMock(command) }));
vi.mock('@tauri-apps/plugin-shell', () => ({ open: (url: string) => openMock(url) }));

import { createTauriLoopbackOAuth } from './loopback-oauth';
import { OAuthCancelledError } from './oauth-driver';

/** Answers each loopback command; `wait` is what oauth_loopback_wait settles with. */
function loopbackCommands(wait: () => Promise<unknown>, listen = async () => 52100) {
  invokeMock.mockImplementation(async (command) => {
    if (command === 'oauth_loopback_listen') {
      return listen();
    }
    if (command === 'oauth_loopback_wait') {
      return wait();
    }
    return undefined;
  });
}

beforeEach(() => {
  invokeMock.mockReset();
  openMock.mockReset().mockResolvedValue(undefined);
});

describe('loopback OAuth', () => {
  it('opens the start URL for the bound port and resolves the callback query', async () => {
    loopbackCommands(async () => 'state=s1&code=c1');

    const query = await createTauriLoopbackOAuth().authorize((uri) => `https://idp.test/?r=${uri}`);

    expect(openMock).toHaveBeenCalledWith('https://idp.test/?r=http://127.0.0.1:52100');
    expect(query.get('code')).toBe('c1');
  });

  it('reports a cancelled wait as cancelled', async () => {
    loopbackCommands(async () => {
      throw { kind: 'loopback_cancelled', message: 'sign-in was cancelled' };
    });

    await expect(
      createTauriLoopbackOAuth().authorize(() => 'https://idp.test/')
    ).rejects.toBeInstanceOf(OAuthCancelledError);
  });

  it('reports a wait that timed out as cancelled', async () => {
    loopbackCommands(async () => {
      throw { kind: 'loopback_timed_out', message: 'sign-in did not come back' };
    });

    await expect(
      createTauriLoopbackOAuth().authorize(() => 'https://idp.test/')
    ).rejects.toBeInstanceOf(OAuthCancelledError);
  });

  it('never opens the browser when cancelled while the port binds', async () => {
    let bound: (port: number) => void = () => {};
    loopbackCommands(
      () => new Promise(() => {}),
      () => new Promise((resolve) => (bound = resolve))
    );
    const oauth = createTauriLoopbackOAuth();
    const flow = oauth.authorize(() => 'https://idp.test/');

    oauth.cancel();
    bound(52100);

    await expect(flow).rejects.toBeInstanceOf(OAuthCancelledError);
    expect(openMock).not.toHaveBeenCalled();
  });
});
