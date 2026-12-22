import { configurePlatform, getStorage } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { getDefaultNormalizer, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { inboxNeedsReauth } from '../../inbox/inbox-watcher';
import { computeCodeChallenge } from '../../utils/pkce';
import {
  apiProblem,
  cancellableResendHost,
  fakeResendHost,
  RESEND_EMAIL,
  RESEND_INBOX,
  RESEND_RETURN_URI,
  renderResendInboxRow,
  resendFeed,
  returnedWith,
} from './__fixtures__/resend-inbox-settings.fixtures';

const KEEP_LINES = getDefaultNormalizer({ collapseWhitespace: false });

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('Resend row in Settings › Inbox', () => {
  it('asks for an account, and reads nothing, while signed out', () => {
    const host = fakeResendHost();

    renderResendInboxRow(host, 'off');

    expect(
      screen.getByText(
        'Get a notification when an email arrives in Resend. Needs a Cuewise account.'
      )
    ).toBeInTheDocument();
    expect(host.api.listResendEmails).not.toHaveBeenCalled();
  });

  it('opens Cloud Sync from Sign in while signed out', async () => {
    const { onOpenSection } = renderResendInboxRow(fakeResendHost(), 'off');

    await userEvent.click(screen.getByRole('button', { name: 'Sign in to connect Resend' }));

    expect(onOpenSection).toHaveBeenCalledWith('cloud-sync', 'Resend');
  });

  it('says Resend will ask for full access before connecting', async () => {
    renderResendInboxRow(fakeResendHost());

    expect(await screen.findByText(/Resend asks for full access/)).toBeInTheDocument();
  });

  it('claims with the verifier whose challenge it started with', async () => {
    const host = fakeResendHost();
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));
    await waitFor(() => expect(host.api.claimIntegration).toHaveBeenCalledOnce());

    const [[, returnUri, challenge]] = host.api.startIntegration.mock.calls;
    const [[, code, verifier]] = host.api.claimIntegration.mock.calls;
    expect(returnUri).toBe(RESEND_RETURN_URI);
    expect(code).toBe('one-time-code');
    expect(await computeCodeChallenge(verifier)).toBe(challenge);
  });

  it('moves focus to Disconnect once connected', async () => {
    renderResendInboxRow(fakeResendHost());

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    expect(await screen.findByRole('button', { name: 'Disconnect Resend' })).toHaveFocus();
  });

  it('stays quiet when the user declines consent', async () => {
    const host = fakeResendHost(null, returnedWith({ error: 'access_denied' }));
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    expect(host.api.claimIntegration).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('asks for full access when the user granted sending only', async () => {
    renderResendInboxRow(fakeResendHost(null, returnedWith({ error: 'insufficient_scope' })));

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Choose Full access/);
  });

  it('says the connect failed when the claim does', async () => {
    const host = fakeResendHost();
    host.api.claimIntegration.mockRejectedValueOnce(apiProblem('provider_claim_invalid'));
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't connect Resend/);
    expect(screen.getByRole('button', { name: 'Connect Resend' })).toBeEnabled();
  });

  it('says the connect failed when consent comes back without a code', async () => {
    const host = fakeResendHost(null, returnedWith({ error: 'connect_failed' }));
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't connect Resend/);
    expect(host.api.claimIntegration).not.toHaveBeenCalled();
  });

  it('offers Cancel while consent is open, if the host can abandon it', async () => {
    renderResendInboxRow(cancellableResendHost());

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    expect(screen.getByRole('button', { name: 'Connect Resend' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('offers no Cancel while connecting when the host cannot abandon consent', async () => {
    const host = fakeResendHost();
    host.authorize.mockImplementation(() => new Promise(() => undefined));
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('cancels a connect quietly', async () => {
    const host = cancellableResendHost();
    renderResendInboxRow(host);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(host.cancel).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Connect Resend' })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('abandons a pending connect when the row closes', async () => {
    const host = cancellableResendHost();
    const { unmount } = renderResendInboxRow(host);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Resend' }));

    unmount();

    expect(host.cancel).toHaveBeenCalled();
  });

  it('names the inboxes it notifies about once connected', async () => {
    renderResendInboxRow(
      fakeResendHost(resendFeed({ inboxes: [RESEND_INBOX, 'hello@cuewise.app'] }))
    );

    expect(
      await screen.findByText(`${RESEND_INBOX}\nhello@cuewise.app`, { normalizer: KEEP_LINES })
    ).toBeInTheDocument();
  });

  it('says when Resend has more inboxes than notify', async () => {
    renderResendInboxRow(
      fakeResendHost(resendFeed({ inboxes: [RESEND_INBOX], moreInboxes: true }))
    );

    expect(
      await screen.findByText(`${RESEND_INBOX}\nResend has more inboxes; only these notify you.`, {
        normalizer: KEEP_LINES,
      })
    ).toBeInTheDocument();
  });

  it('says all received mail notifies when the account has no inboxes', async () => {
    renderResendInboxRow(fakeResendHost(resendFeed()));

    expect(
      await screen.findByText('Notifying you about all mail Resend receives.')
    ).toBeInTheDocument();
  });

  it('lists no emails in Settings', async () => {
    renderResendInboxRow(
      fakeResendHost(resendFeed({ inboxes: [RESEND_INBOX], emails: [RESEND_EMAIL] }))
    );

    await screen.findByRole('button', { name: 'Disconnect Resend' });

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('offers Reconnect after Resend stopped accepting the grant', async () => {
    const host = fakeResendHost();
    host.api.listResendEmails.mockRejectedValue(apiProblem('provider_reauth_required'));

    renderResendInboxRow(host);

    expect(await screen.findByText(/Resend stopped accepting/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reconnect Resend' })).toBeInTheDocument();
  });

  it('still offers Reconnect when the refused grant cannot be remembered', async () => {
    const host = fakeResendHost();
    host.api.listResendEmails.mockRejectedValue(apiProblem('provider_reauth_required'));
    vi.spyOn(getStorage(), 'set').mockRejectedValueOnce(new Error('storage full'));

    renderResendInboxRow(host);

    expect(await screen.findByRole('button', { name: 'Reconnect Resend' })).toBeInTheDocument();
  });

  it('disconnects a refused grant, so devices stop asking to reconnect', async () => {
    const host = fakeResendHost();
    host.api.listResendEmails.mockRejectedValue(apiProblem('provider_reauth_required'));
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Resend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tap again to disconnect Resend' }));

    expect(host.api.disconnectIntegration).toHaveBeenCalledWith('resend');
    expect(await screen.findByRole('button', { name: 'Connect Resend' })).toBeInTheDocument();
    expect(await inboxNeedsReauth('resend')).toBe(false);
  });

  it('remembers a refused grant it was told about, so the notification is not repeated', async () => {
    const host = fakeResendHost();
    host.api.listResendEmails.mockRejectedValue(apiProblem('provider_reauth_required'));

    renderResendInboxRow(host);
    await screen.findByText(/Resend stopped accepting/);

    expect(await inboxNeedsReauth('resend')).toBe(true);
  });

  it('says the sign-in expired while sync still reports a session', async () => {
    const host = fakeResendHost();
    host.api.listResendEmails.mockRejectedValue(apiProblem('invalid_token'));

    renderResendInboxRow(host);

    // Sync still reports a session, so Account & Sync has nothing to sign in with yet: no button.
    expect(
      await screen.findByText(
        'Your Cuewise sign-in has expired. Sign in again under Account & Sync.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign in/ })).not.toBeInTheDocument();
  });

  it('says the sign-in expired once sync reports it', () => {
    renderResendInboxRow(fakeResendHost(), 'needs_reauth');

    expect(
      screen.getByText(
        'Get a notification when an email arrives in Resend. Your Cuewise sign-in has expired.'
      )
    ).toBeInTheDocument();
  });

  it('offers to sign in again once sync reports the sign-in expired', async () => {
    const { onOpenSection } = renderResendInboxRow(fakeResendHost(), 'needs_reauth');

    await userEvent.click(screen.getByRole('button', { name: 'Sign in again to connect Resend' }));

    expect(onOpenSection).toHaveBeenCalledWith('cloud-sync', 'Resend');
  });

  it('offers no sign-in while one is under way', () => {
    renderResendInboxRow(fakeResendHost(), 'connecting');

    expect(
      screen.getByText('Get a notification when an email arrives in Resend. Signing in to Cuewise…')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign in/ })).not.toBeInTheDocument();
  });

  it('retries a failed check', async () => {
    const host = fakeResendHost(resendFeed());
    host.api.listResendEmails.mockRejectedValueOnce(new Error('offline'));
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Disconnect Resend' })).toBeInTheDocument();
  });

  it('keeps Disconnect available after it fails', async () => {
    const host = fakeResendHost(resendFeed());
    host.api.disconnectIntegration.mockRejectedValueOnce(new Error('offline'));
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Resend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tap again to disconnect Resend' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't disconnect/);
    expect(screen.getByRole('button', { name: 'Disconnect Resend' })).toBeEnabled();
  });

  it('asks for a second tap before disconnecting', async () => {
    const host = fakeResendHost(resendFeed());
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Resend' }));

    expect(host.api.disconnectIntegration).not.toHaveBeenCalled();
  });

  it('disconnects on the second tap', async () => {
    const host = fakeResendHost(resendFeed());
    renderResendInboxRow(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Resend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tap again to disconnect Resend' }));

    expect(host.api.disconnectIntegration).toHaveBeenCalledWith('resend');
    expect(await screen.findByRole('button', { name: 'Connect Resend' })).toBeInTheDocument();
  });
});
