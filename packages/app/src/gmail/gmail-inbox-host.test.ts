import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMAIL, fakeAuth, gmailHost, noGrant } from './__fixtures__/gmail.fixtures';
import { GmailConsentDeclinedError } from './gmail-auth';
import { senderName } from './gmail-inbox-host';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('Gmail connect', () => {
  it('remembers the account Google signed in', async () => {
    const { host } = await gmailHost([], { connected: false });

    expect(await host.connect()).toBe('connected');
    expect(await host.account()).toEqual({ email: EMAIL, needsReconnect: false });
  });

  it('asks for consent interactively, from the click', async () => {
    const { host, auth } = await gmailHost([], { connected: false });

    await host.connect();

    expect(auth.token).toHaveBeenCalledWith(true);
  });

  it('reads a closed consent window as declined', async () => {
    const auth = fakeAuth({
      token: vi.fn(async () => {
        throw new GmailConsentDeclinedError('The user did not approve access.');
      }),
    });
    const { host } = await gmailHost([], { auth, connected: false });

    expect(await host.connect()).toBe('declined');
    expect(await host.account()).toBeNull();
  });

  it('reads a refused browser permission as declined', async () => {
    const auth = fakeAuth({ requestAccess: vi.fn(async () => false) });
    const { host } = await gmailHost([], { auth, connected: false });

    expect(await host.connect()).toBe('declined');
  });
});

describe('Gmail unread list', () => {
  it('is null while no account is connected', async () => {
    const { host } = await gmailHost([], { connected: false });

    expect(await host.listUnread()).toEqual({ kind: 'not-connected' });
  });

  it('turns each unread message into a notice that opens its thread', async () => {
    const { host } = await gmailHost([
      { id: 'm1', from: '"Maya Chen" <maya@example.com>', subject: 'Launch post', internalDate: 5 },
    ]);

    expect(await host.listUnread()).toEqual({
      kind: 'emails',
      emails: [
        {
          id: 'm1',
          sender: 'Maya Chen',
          subject: 'Launch post',
          receivedAt: 5,
          url: 'https://mail.google.com/mail/?authuser=kes%40example.com#inbox/t_m1',
        },
      ],
    });
  });

  it('fetches each message once, then reads it from the cache', async () => {
    const { host, fetchFn } = await gmailHost([{ id: 'm1', subject: 'Hi' }]);
    await host.listUnread();
    fetchFn.mockClear();

    await host.listUnread();

    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it('retries once with a fresh token after a 401', async () => {
    const { host, auth } = await gmailHost([], { status: 401 });

    expect(await host.listUnread()).toEqual({ kind: 'reauth' });

    expect(auth.forget).toHaveBeenCalledExactlyOnceWith('token-1');
  });

  it('pauses checks once Google stops issuing tokens', async () => {
    const { host } = await gmailHost([], { auth: fakeAuth({ token: noGrant() }) });
    expect(await host.listUnread()).toEqual({ kind: 'reauth' });

    expect(await host.listUnread()).toEqual({ kind: 'not-connected' });
    expect(await host.account()).toEqual({ email: EMAIL, needsReconnect: true });
  });

  it('passes a Gmail outage through for the next wake to retry', async () => {
    const { host } = await gmailHost([], { status: 503 });

    await expect(host.listUnread()).rejects.toThrow('Gmail API: 503');
  });
});

describe('Gmail disconnect', () => {
  it('revokes the token and forgets the account', async () => {
    const { host, fetchFn } = await gmailHost([]);

    await host.disconnect();

    expect(fetchFn).toHaveBeenCalledWith(
      'https://oauth2.googleapis.com/revoke?token=token-1',
      expect.objectContaining({ method: 'POST' })
    );
    expect(await host.account()).toBeNull();
  });
});

describe('senderName', () => {
  it('keeps the display name of a named address', () => {
    expect(senderName('"Maya Chen" <maya@example.com>')).toBe('Maya Chen');
  });

  it('falls back to the bare address', () => {
    expect(senderName('<maya@example.com>')).toBe('maya@example.com');
  });
});
