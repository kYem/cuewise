// @vitest-environment jsdom
import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMAIL, fakeAuth, gmailHost, noGrant } from './__fixtures__/gmail.fixtures';
import { type GmailAuth, GmailConsentDeclinedError } from './gmail-auth';
import { isGmailConnected, senderName } from './gmail-inbox-host';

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

    expect(auth.token).toHaveBeenCalledWith(true, undefined);
  });

  it('tells the sign-in whom to call once Google sends the user back', async () => {
    const { host, auth } = await gmailHost([], { connected: false });
    const onApproved = vi.fn();

    await host.connect(onApproved);

    expect(auth.token).toHaveBeenCalledWith(true, onApproved);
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

  it('tells an unreachable Google apart from a refusal', async () => {
    const auth = fakeAuth({ token: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) });
    const { host } = await gmailHost([], { auth, connected: false });

    expect(await host.connect()).toBe('offline');
  });

  it('reads a refused profile as a failed connect', async () => {
    const { host } = await gmailHost([], { status: 403, connected: false });

    expect(await host.connect()).toBe('failed');
  });
});

describe('Gmail unread list', () => {
  it('is not connected while no account is stored', async () => {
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
          to: 'kes@example.com',
        },
      ],
      address: 'kes@example.com',
    });
  });

  it('fetches each message once, then reads it from the cache', async () => {
    const { host, fetchFn } = await gmailHost([{ id: 'm1', subject: 'Hi' }]);
    await host.listUnread();
    fetchFn.mockClear();

    await host.listUnread();

    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it('reads the inbox with a fresh token after a 401', async () => {
    const auth = fakeAuth({
      token: vi.fn().mockResolvedValueOnce('token-1').mockResolvedValue('token-2'),
    });
    const { host, fetchFn } = await gmailHost([], { auth, statuses: [401] });

    expect(await host.listUnread()).toEqual({
      kind: 'emails',
      emails: [],
      address: 'kes@example.com',
    });
    expect(auth.forget).toHaveBeenCalledExactlyOnceWith('token-1');
    expect(fetchFn.mock.calls.at(-1)?.[1]?.headers).toEqual({ Authorization: 'Bearer token-2' });
  });

  it('asks to reconnect when a fresh token is also refused', async () => {
    const { host } = await gmailHost([], { status: 401 });

    expect(await host.listUnread()).toEqual({ kind: 'reauth' });
  });

  it('asks to reconnect when Gmail refuses access with a 403', async () => {
    const { host } = await gmailHost([], { status: 403 });

    expect(await host.listUnread()).toEqual({ kind: 'reauth' });
  });

  it('lists the newest email first', async () => {
    const { host } = await gmailHost([
      { id: 'old', internalDate: 1 },
      { id: 'new', internalDate: 9 },
    ]);

    const feed = await host.listUnread();

    expect(feed.kind === 'emails' && feed.emails.map((email) => email.id)).toEqual(['new', 'old']);
  });

  it('skips a message deleted between the list and its read', async () => {
    const { host } = await gmailHost([{ id: 'gone', deleted: true }, { id: 'kept' }]);

    const feed = await host.listUnread();

    expect(feed.kind === 'emails' && feed.emails.map((email) => email.id)).toEqual(['kept']);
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

  it('keeps the Google grant while Calendar still uses it', async () => {
    const { host, auth, fetchFn } = await gmailHost([], { grantShared: true });

    await host.disconnect();

    expect(auth.forget).toHaveBeenCalledExactlyOnceWith('token-1');
    expect(fetchFn).not.toHaveBeenCalledWith(
      expect.stringContaining('oauth2.googleapis.com/revoke'),
      expect.anything()
    );
  });

  it('forgets the account when Google already dropped the grant', async () => {
    const { host, fetchFn } = await gmailHost([], { auth: fakeAuth({ token: noGrant() }) });

    await host.disconnect();

    expect(await host.account()).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('Gmail auth the host stores itself', () => {
  it('deletes the stored grant on disconnect even when Google already dropped it', async () => {
    const clear = vi.fn(async () => {});
    const { host } = await gmailHost([], { auth: fakeAuth({ token: noGrant(), clear }) });

    await host.disconnect();

    expect(clear).toHaveBeenCalledOnce();
  });

  it('deletes the stored grant on disconnect while offline', async () => {
    const clear = vi.fn(async () => {});
    const token = vi.fn<GmailAuth['token']>(async () => {
      throw new TypeError('Failed to fetch');
    });
    const { host } = await gmailHost([], { auth: fakeAuth({ token, clear }) });

    await host.disconnect();

    expect(clear).toHaveBeenCalledOnce();
  });

  it('deletes the stored grant on disconnect', async () => {
    const clear = vi.fn(async () => {});
    const { host } = await gmailHost([], { auth: fakeAuth({ clear }) });

    await host.disconnect();

    expect(clear).toHaveBeenCalledOnce();
  });

  it('passes cancel through to an auth that can cancel a sign-in', async () => {
    const cancel = vi.fn();
    const { host } = await gmailHost([], { auth: fakeAuth({ cancel }) });

    host.cancel?.();

    expect(cancel).toHaveBeenCalledOnce();
  });

  it('offers no cancel when the auth cannot cancel a sign-in', async () => {
    const { host } = await gmailHost([]);

    expect(host.cancel).toBeUndefined();
  });
});

describe('isGmailConnected', () => {
  it('is true once an account is connected', async () => {
    await gmailHost([]);

    expect(await isGmailConnected()).toBe(true);
  });

  it('is false while Gmail waits to be reconnected', async () => {
    const { host } = await gmailHost([], { auth: fakeAuth({ token: noGrant() }) });
    await host.listUnread();

    expect(await isGmailConnected()).toBe(false);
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
