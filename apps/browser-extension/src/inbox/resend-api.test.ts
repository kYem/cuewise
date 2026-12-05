import { describe, expect, it } from 'vitest';
import { NOW, resendEmail, resendFetch } from './__fixtures__/inbox-watcher.fixtures';
import { listReceivedEmails, ResendKeyRejectedError, ResendUnavailableError } from './resend-api';

describe('listReceivedEmails', () => {
  it('reads the received list with the user key', async () => {
    const fetchFn = resendFetch(200, { object: 'list', has_more: false, data: [] });

    await listReceivedEmails('re_key', fetchFn);

    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails/receiving?limit=50');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer re_key');
  });

  it('turns each email into a notice that links into the dashboard', async () => {
    const fetchFn = resendFetch(200, { data: [resendEmail('em_1')] });

    expect(await listReceivedEmails('re_key', fetchFn)).toEqual([
      {
        id: 'em_1',
        sender: 'em_1@example.com',
        subject: 'Subject em_1',
        receivedAt: NOW,
        url: 'https://resend.com/emails/receiving/em_1',
      },
    ]);
  });

  it('labels an email that has no subject', async () => {
    const fetchFn = resendFetch(200, { data: [resendEmail('em_1', { subject: '' })] });

    const [email] = await listReceivedEmails('re_key', fetchFn);

    expect(email?.subject).toBe('(no subject)');
  });

  it.each([401, 403])('reports a key Resend refuses with %i', async (status) => {
    const fetchFn = resendFetch(status, { name: 'restricted_api_key' });

    await expect(listReceivedEmails('re_key', fetchFn)).rejects.toThrow(ResendKeyRejectedError);
  });

  it('reports a Resend outage as retryable', async () => {
    const fetchFn = resendFetch(503, 'down');

    await expect(listReceivedEmails('re_key', fetchFn)).rejects.toThrow(ResendUnavailableError);
  });

  it('reports a body without an email list as retryable', async () => {
    const fetchFn = resendFetch(200, { object: 'error' });

    await expect(listReceivedEmails('re_key', fetchFn)).rejects.toThrow(ResendUnavailableError);
  });
});
