import { RESEND_THREADS_PER_INBOX } from '@cuewise/shared';
import { describe, expect, it } from 'vitest';
import {
  apiProblem,
  fakeResendHost,
  resendNotice,
} from '../components/settings/__fixtures__/resend-inbox-settings.fixtures';
import { createResendInboxSource } from './resend-inbox-source';

function rejecting(code: string) {
  const { api } = fakeResendHost();
  api.listResendEmails.mockRejectedValue(apiProblem(code));
  return createResendInboxSource(api);
}

describe('createResendInboxSource', () => {
  it('reads as not connected while there is no Cuewise session', async () => {
    expect(await rejecting('invalid_token').list()).toEqual({ kind: 'not-connected' });
  });

  it('asks to reconnect once Resend dropped the grant', async () => {
    expect(await rejecting('provider_reauth_required').list()).toEqual({ kind: 'reauth' });
  });

  it('passes other faults through for the next wake to retry', async () => {
    await expect(rejecting('server_error').list()).rejects.toThrow('server_error');
  });

  it('reports inbox threads as unread mail', async () => {
    const { api } = fakeResendHost([{ ...resendNotice('th_1:1'), threadId: 'th_1' }]);

    expect(await createResendInboxSource(api).list()).toMatchObject({
      unread: { count: 1, more: false },
    });
  });

  it('says there may be more unread mail once an inbox fills its share', async () => {
    const threads = Array.from({ length: RESEND_THREADS_PER_INBOX }, (_, i) => ({
      ...resendNotice(`th_${i}:1`),
      threadId: `th_${i}`,
      to: 'hi@example.app',
    }));

    expect(await createResendInboxSource(fakeResendHost(threads).api).list()).toMatchObject({
      unread: { count: RESEND_THREADS_PER_INBOX, more: true },
    });
  });

  it('reports no unread total for mail outside an inbox', async () => {
    const { api } = fakeResendHost([resendNotice('em_1')]);

    const feed = await createResendInboxSource(api).list();

    expect(feed.kind === 'emails' && feed.unread).toBeUndefined();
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
