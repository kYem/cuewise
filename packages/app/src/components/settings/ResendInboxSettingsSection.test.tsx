import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  fakeResendInboxHost,
  renderResendInboxSection,
} from './__fixtures__/resend-inbox-settings.fixtures';

describe('Resend inbox settings', () => {
  it('connects with the pasted key, trimmed', async () => {
    const host = fakeResendInboxHost();
    renderResendInboxSection(host);

    await userEvent.type(await screen.findByLabelText('Resend API key'), '  re_key ');
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

    expect(host.connect).toHaveBeenCalledWith('re_key');
    expect(await screen.findByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
  });

  it('says why Resend refused the key', async () => {
    const host = fakeResendInboxHost('disconnected', 'invalid_key');
    renderResendInboxSection(host);

    await userEvent.type(await screen.findByLabelText('Resend API key'), 're_bad');
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

    expect(await screen.findByText(/Resend refused that key/)).toBeInTheDocument();
  });

  it('asks for a new key once Resend stops accepting the stored one', async () => {
    renderResendInboxSection(fakeResendInboxHost('rejected'));

    expect(await screen.findByText(/Resend stopped accepting this key/)).toBeInTheDocument();
    expect(screen.getByLabelText('Resend API key')).toBeInTheDocument();
  });

  it('forgets the key on disconnect', async () => {
    const host = fakeResendInboxHost('connected');
    renderResendInboxSection(host);

    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));

    expect(host.disconnect).toHaveBeenCalledOnce();
    expect(await screen.findByLabelText('Resend API key')).toBeInTheDocument();
  });
});
