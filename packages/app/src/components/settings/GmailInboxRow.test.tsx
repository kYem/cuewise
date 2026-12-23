import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { inboxNeedsReauth } from '../../inbox/inbox-watcher';
import {
  approvedGmailHost,
  cancellableGmailHost,
  connectedAccount,
  fakeGmailHost,
  GMAIL_EMAIL,
  gmailNotice,
  renderGmailInboxSection,
} from './__fixtures__/gmail-inbox-settings.fixtures';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('Gmail row in Settings › Inbox', () => {
  it('offers to connect, and reads nothing, before Gmail is connected', async () => {
    const host = fakeGmailHost(null);

    renderGmailInboxSection(host);

    expect(await screen.findByRole('button', { name: 'Connect Gmail' })).toBeInTheDocument();
    expect(host.listUnread).not.toHaveBeenCalled();
  });

  it('shows the account once connected', async () => {
    renderGmailInboxSection(fakeGmailHost(null));

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    expect(await screen.findByText(GMAIL_EMAIL)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect Gmail' })).toBeInTheDocument();
  });

  it('says so when the user declines Google consent', async () => {
    renderGmailInboxSection(fakeGmailHost(null, { connectResult: 'declined' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    expect(await screen.findByText(/Gmail was not connected/)).toBeInTheDocument();
  });

  it('shows the account, not its emails, once connected', async () => {
    renderGmailInboxSection(fakeGmailHost(connectedAccount, { recent: [gmailNotice('m1')] }));

    expect(await screen.findByText(GMAIL_EMAIL)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('asks to reconnect after Google stopped accepting access', async () => {
    const host = fakeGmailHost({ email: GMAIL_EMAIL, needsReconnect: true });

    renderGmailInboxSection(host);

    expect(await screen.findByRole('button', { name: 'Reconnect' })).toBeInTheDocument();
    expect(host.listUnread).not.toHaveBeenCalled();
  });

  it('announces paused checks as a problem', async () => {
    renderGmailInboxSection(fakeGmailHost({ email: GMAIL_EMAIL, needsReconnect: true }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Checks are paused/);
  });

  it('can disconnect while checks are paused', async () => {
    const host = fakeGmailHost({ email: GMAIL_EMAIL, needsReconnect: true });
    renderGmailInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Gmail' }));

    expect(host.disconnect).toHaveBeenCalledOnce();
  });

  it('asks to reconnect when Google refuses access while Settings is open', async () => {
    const host = fakeGmailHost(connectedAccount);
    host.listUnread.mockResolvedValue({ kind: 'reauth' });

    renderGmailInboxSection(host);

    expect(await screen.findByRole('button', { name: 'Reconnect' })).toBeInTheDocument();
    expect(await inboxNeedsReauth('gmail')).toBe(true);
  });

  it('offers a retry when the inbox cannot be read', async () => {
    const host = fakeGmailHost(connectedAccount);
    host.listUnread.mockRejectedValueOnce(new Error('Gmail API: 500'));

    renderGmailInboxSection(host);
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Disconnect Gmail' })).toBeInTheDocument();
  });

  it('points to the network when Google is unreachable', async () => {
    renderGmailInboxSection(fakeGmailHost(null, { connectResult: 'offline' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    expect(await screen.findByText(/Couldn't reach Google/)).toBeInTheDocument();
  });

  it('points to the Google sign-in when Google refuses to connect', async () => {
    renderGmailInboxSection(fakeGmailHost(null, { connectResult: 'failed' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    expect(await screen.findByText(/Check you're signed in to Google/)).toBeInTheDocument();
  });

  it('lets the user cancel a sign-in left waiting on the browser', async () => {
    const host = cancellableGmailHost();
    renderGmailInboxSection(host);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(host.cancel).toHaveBeenCalledOnce();
    expect(await screen.findByRole('button', { name: 'Connect Gmail' })).toBeEnabled();
  });

  it('hides Cancel once Google sends the user back', async () => {
    renderGmailInboxSection(approvedGmailHost());

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Connect Gmail' })).toBeDisabled();
  });

  it('cancels a sign-in left waiting when Settings closes', async () => {
    const host = cancellableGmailHost();
    const { unmount } = renderGmailInboxSection(host);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    unmount();

    expect(host.cancel).toHaveBeenCalledOnce();
  });

  it('cancels nothing when Settings closes after a connect finished', async () => {
    const host = { ...fakeGmailHost(null), cancel: vi.fn() };
    const { unmount } = renderGmailInboxSection(host);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));
    await screen.findByText(GMAIL_EMAIL);

    unmount();

    expect(host.cancel).not.toHaveBeenCalled();
  });

  it('lets the user cancel a reconnect left waiting on the browser', async () => {
    const host = cancellableGmailHost({ email: GMAIL_EMAIL, needsReconnect: true });
    renderGmailInboxSection(host);
    await userEvent.click(await screen.findByRole('button', { name: /Reconnect/ }));

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(host.cancel).toHaveBeenCalledOnce();
  });

  it('offers no Cancel when the host cannot cancel a sign-in', async () => {
    const host = fakeGmailHost(null);
    host.connect.mockReturnValue(new Promise(() => {}));
    renderGmailInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('reconnects from the paused state', async () => {
    const host = fakeGmailHost({ email: GMAIL_EMAIL, needsReconnect: true });
    renderGmailInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Reconnect' }));

    // The paused view also has a Disconnect button, so wait for Reconnect to go before asserting.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Reconnect' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Disconnect Gmail' })).toHaveFocus();
  });

  it('keeps Disconnect available after it fails', async () => {
    const host = fakeGmailHost(connectedAccount);
    host.disconnect.mockRejectedValueOnce(new Error('offline'));
    renderGmailInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Gmail' }));

    expect(await screen.findByText(/Couldn't disconnect Gmail/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect Gmail' })).toBeEnabled();
  });

  it('offers to connect again after disconnecting', async () => {
    const host = fakeGmailHost(connectedAccount);
    renderGmailInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Gmail' }));

    expect(host.disconnect).toHaveBeenCalledOnce();
    expect(await screen.findByRole('button', { name: 'Connect Gmail' })).toBeInTheDocument();
  });
});
