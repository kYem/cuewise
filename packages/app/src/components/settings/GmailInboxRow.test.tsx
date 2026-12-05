import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  connectedAccount,
  fakeGmailHost,
  GMAIL_EMAIL,
  gmailNotice,
  renderGmailInboxSection,
} from './__fixtures__/gmail-inbox-settings.fixtures';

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
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
  });

  it('says so when the user declines Google consent', async () => {
    renderGmailInboxSection(fakeGmailHost(null, [], 'declined'));

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Gmail' }));

    expect(await screen.findByText(/Gmail was not connected/)).toBeInTheDocument();
  });

  it('links the most recent unread emails into Gmail', async () => {
    renderGmailInboxSection(fakeGmailHost(connectedAccount, [gmailNotice('m1')]));

    const link = await screen.findByRole('link', { name: /Sender m1/ });

    expect(link).toHaveAttribute('href', gmailNotice('m1').url);
  });

  it('asks to reconnect after Google stopped accepting access', async () => {
    const host = fakeGmailHost({ email: GMAIL_EMAIL, needsReconnect: true });

    renderGmailInboxSection(host);

    expect(await screen.findByRole('button', { name: 'Reconnect' })).toBeInTheDocument();
    expect(host.listUnread).not.toHaveBeenCalled();
  });

  it('keeps Disconnect available after it fails', async () => {
    const host = fakeGmailHost(connectedAccount);
    host.disconnect.mockRejectedValueOnce(new Error('offline'));
    renderGmailInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));

    expect(await screen.findByText(/Couldn't disconnect Gmail/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeEnabled();
  });

  it('offers to connect again after disconnecting', async () => {
    const host = fakeGmailHost(connectedAccount);
    renderGmailInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));

    expect(host.disconnect).toHaveBeenCalledOnce();
    expect(await screen.findByRole('button', { name: 'Connect Gmail' })).toBeInTheDocument();
  });
});
