import { describe, expect, it } from 'vitest';
import {
  apiProblem,
  fakeResendHost,
  RESEND_EMAIL,
  RESEND_INBOX,
  resendFeed,
} from '../components/settings/__fixtures__/resend-inbox-settings.fixtures';
import { createResendInboxSource } from './resend-inbox-source';

function rejecting(code: string) {
  const { api } = fakeResendHost();
  api.listResendEmails.mockRejectedValue(apiProblem(code));
  return createResendInboxSource(api);
}

describe('createResendInboxSource', () => {
  it('lists the emails of a connected feed', async () => {
    const { api } = fakeResendHost(resendFeed({ inboxes: [RESEND_INBOX], emails: [RESEND_EMAIL] }));

    expect(await createResendInboxSource(api).list()).toEqual({
      kind: 'emails',
      emails: [RESEND_EMAIL],
    });
  });

  it('reads as not connected while there is no Cuewise session', async () => {
    expect(await rejecting('invalid_token').list()).toEqual({ kind: 'not-connected' });
  });

  it('asks to reconnect once Resend dropped the grant', async () => {
    expect(await rejecting('provider_reauth_required').list()).toEqual({ kind: 'reauth' });
  });

  it('passes other faults through for the next wake to retry', async () => {
    await expect(rejecting('server_error').list()).rejects.toThrow('server_error');
  });

  it('marks a thread read in the inbox it arrived at', async () => {
    const { api } = fakeResendHost();
    const source = createResendInboxSource(api);

    await source.act?.(
      {
        id: 'th_1:1',
        sender: 's',
        subject: 'x',
        receivedAt: 1,
        url: 'u',
        to: 'hi@example.app',
        threadId: 'th_1',
      },
      'read'
    );

    expect(api.actOnResendThread).toHaveBeenCalledExactlyOnceWith({
      inbox: 'hi@example.app',
      threadId: 'th_1',
      action: 'read',
    });
  });

  it('refuses an email with no thread', async () => {
    const { api } = fakeResendHost();

    await expect(
      createResendInboxSource(api).act?.(
        { id: 'em_1', sender: 's', subject: 'x', receivedAt: 1, url: 'u', to: 'hi@example.app' },
        'trash'
      )
    ).rejects.toThrow();
    expect(api.actOnResendThread).not.toHaveBeenCalled();
  });
});
