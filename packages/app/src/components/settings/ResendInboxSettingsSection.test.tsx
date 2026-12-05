import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  fakeResendApi,
  renderResendInboxSection,
  resendNotice,
} from './__fixtures__/resend-inbox-settings.fixtures';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('Resend inbox settings', () => {
  it('asks for Cloud Sync, and reads nothing, while signed out', () => {
    const api = fakeResendApi();

    renderResendInboxSection(api, 'off');

    expect(screen.getByText('Turn on Cloud Sync to connect Resend.')).toBeInTheDocument();
    expect(api.listResendEmails).not.toHaveBeenCalled();
  });

  it('connects with the pasted key, trimmed', async () => {
    const api = fakeResendApi();
    renderResendInboxSection(api);

    await userEvent.type(await screen.findByLabelText('Resend API key'), '  re_key ');
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

    expect(api.connectResend).toHaveBeenCalledWith('re_key');
    expect(await screen.findByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
  });

  it('says why Resend refused the key', async () => {
    renderResendInboxSection(fakeResendApi(null, false));

    await userEvent.type(await screen.findByLabelText('Resend API key'), 're_bad');
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

    expect(await screen.findByText(/Resend refused that key/)).toBeInTheDocument();
  });

  it('links the most recent emails into Resend once connected', async () => {
    renderResendInboxSection(fakeResendApi([resendNotice('em_1')]));

    const link = await screen.findByRole('link', { name: /em_1@example.com/ });

    expect(link).toHaveAttribute('href', 'https://resend.com/emails/receiving/em_1');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('forgets the key on disconnect', async () => {
    const api = fakeResendApi([]);
    renderResendInboxSection(api);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));

    expect(api.disconnectResend).toHaveBeenCalledOnce();
    expect(await screen.findByLabelText('Resend API key')).toBeInTheDocument();
  });
});
