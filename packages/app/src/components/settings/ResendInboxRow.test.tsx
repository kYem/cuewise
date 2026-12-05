import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { inboxNeedsReauth, markInboxReauth } from '../../inbox/inbox-watcher';
import {
  apiProblem,
  fakeResendApi,
  renderResendInboxRow,
  resendNotice,
} from './__fixtures__/resend-inbox-settings.fixtures';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('Resend row in Settings › Inbox', () => {
  it('asks for Cloud Sync, and reads nothing, while signed out', () => {
    const api = fakeResendApi();

    renderResendInboxRow(api, 'off');

    expect(screen.getByText('Turn on Cloud Sync to connect Resend.')).toBeInTheDocument();
    expect(api.listResendEmails).not.toHaveBeenCalled();
  });

  it('connects with the pasted key, trimmed', async () => {
    const api = fakeResendApi();
    renderResendInboxRow(api);

    await userEvent.type(await screen.findByLabelText('Resend API key'), '  re_key ');
    await userEvent.click(screen.getByRole('button', { name: 'Connect Resend' }));

    expect(api.connectResend).toHaveBeenCalledWith('re_key');
    expect(await screen.findByRole('button', { name: 'Disconnect Resend' })).toBeInTheDocument();
  });

  it('moves focus to Disconnect once connected', async () => {
    renderResendInboxRow(fakeResendApi());

    await userEvent.type(await screen.findByLabelText('Resend API key'), 're_key{Enter}');

    expect(await screen.findByRole('button', { name: 'Disconnect Resend' })).toHaveFocus();
  });

  it('says why Resend refused the key', async () => {
    renderResendInboxRow(fakeResendApi(null, false));

    await userEvent.type(await screen.findByLabelText('Resend API key'), 're_bad');
    await userEvent.click(screen.getByRole('button', { name: 'Connect Resend' }));

    expect(await screen.findByText(/Resend refused that key/)).toBeInTheDocument();
  });

  it('links the most recent emails into Resend once connected', async () => {
    renderResendInboxRow(fakeResendApi([resendNotice('em_1')]));

    const link = await screen.findByRole('link', { name: /em_1@example.com/ });

    expect(link).toHaveAttribute('href', 'https://resend.com/inboxes/support@cuewise.app/em_1');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('asks for a new key after Resend stopped accepting the old one', async () => {
    const api = fakeResendApi();
    api.listResendEmails.mockRejectedValue(apiProblem('provider_reauth_required'));

    renderResendInboxRow(api);

    expect(await screen.findByText(/Resend stopped accepting your key/)).toBeInTheDocument();
    expect(screen.getByLabelText('Resend API key')).toBeInTheDocument();
  });

  it('still asks for a new key once the API has dropped the refused one', async () => {
    await markInboxReauth('resend');

    renderResendInboxRow(fakeResendApi(null));

    expect(await screen.findByText(/Resend stopped accepting your key/)).toBeInTheDocument();
  });

  it('remembers a refused key it was told about, so the notification is not repeated', async () => {
    const api = fakeResendApi();
    api.listResendEmails.mockRejectedValue(apiProblem('provider_reauth_required'));

    renderResendInboxRow(api);
    await screen.findByText(/Resend stopped accepting your key/);

    expect(await inboxNeedsReauth('resend')).toBe(true);
  });

  it('sends the user to Cloud Sync when the Cuewise sign-in expired', async () => {
    const api = fakeResendApi();
    api.listResendEmails.mockRejectedValue(apiProblem('invalid_token'));

    renderResendInboxRow(api);

    expect(await screen.findByText(/Your Cuewise sign-in has expired/)).toBeInTheDocument();
  });

  it('retries a failed check', async () => {
    const api = fakeResendApi([]);
    api.listResendEmails.mockRejectedValueOnce(new Error('offline'));
    renderResendInboxRow(api);

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Disconnect Resend' })).toBeInTheDocument();
  });

  it('keeps Disconnect available after it fails', async () => {
    const api = fakeResendApi([]);
    api.disconnectResend.mockRejectedValueOnce(new Error('offline'));
    renderResendInboxRow(api);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Resend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tap again to disconnect Resend' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't disconnect/);
    expect(screen.getByRole('button', { name: 'Disconnect Resend' })).toBeEnabled();
  });

  it('asks for a second tap before forgetting the key', async () => {
    const api = fakeResendApi([]);
    renderResendInboxRow(api);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Resend' }));

    expect(api.disconnectResend).not.toHaveBeenCalled();
  });

  it('forgets the key on the second tap', async () => {
    const api = fakeResendApi([]);
    renderResendInboxRow(api);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect Resend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tap again to disconnect Resend' }));

    expect(api.disconnectResend).toHaveBeenCalledOnce();
    expect(await screen.findByLabelText('Resend API key')).toBeInTheDocument();
  });
});
