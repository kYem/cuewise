import { describe, expect, it, vi } from 'vitest';
import {
  resendAnswering,
  resendEmail,
  resendInbox,
  resendRoutes,
  resendThread,
} from './__fixtures__/resend.fixtures';
import { ProviderUnavailableError } from './oauth/provider-errors';
import { listReceivedEmails, ResendAuthError } from './resend-client';

describe('listReceivedEmails', () => {
  it('reads the received list with the key as a bearer token', async () => {
    const fetchFn = resendAnswering(200);

    await listReceivedEmails(fetchFn, 're_key', 5);

    const [url, init] = fetchFn.mock.calls.at(-1) ?? [];
    expect(url).toBe('https://api.resend.com/emails/receiving?limit=5');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer re_key');
  });

  it('turns each email into a notice that links into the dashboard', async () => {
    const fetchFn = resendAnswering(200, { data: [resendEmail('em_1')] });

    expect((await listReceivedEmails(fetchFn, 're_key')).emails).toEqual([
      {
        id: 'em_1',
        sender: 'em_1@example.com',
        subject: 'Subject em_1',
        receivedAt: Date.parse('2026-12-05T12:00:00.000Z'),
        url: 'https://resend.com/inboxes/support@cuewise.app',
        to: 'support@cuewise.app',
      },
    ]);
  });

  it('links to the inbox address inside a display name', async () => {
    const fetchFn = resendAnswering(200, {
      data: [resendEmail('em_1', { to: ['Support <support@cuewise.app>'] })],
    });

    const {
      emails: [email],
    } = await listReceivedEmails(fetchFn, 're_key');

    expect(email?.url).toBe('https://resend.com/inboxes/support@cuewise.app');
  });

  it('falls back to the received list without a recipient', async () => {
    const fetchFn = resendAnswering(200, { data: [resendEmail('em_1', { to: [] })] });

    const {
      emails: [email],
    } = await listReceivedEmails(fetchFn, 're_key');

    expect(email?.url).toBe('https://resend.com/emails/receiving');
  });

  it('labels an email that has no subject', async () => {
    const fetchFn = resendAnswering(200, { data: [resendEmail('em_1', { subject: '' })] });

    const {
      emails: [email],
    } = await listReceivedEmails(fetchFn, 're_key');

    expect(email?.subject).toBe('(no subject)');
  });

  it('skips an item that is not an email', async () => {
    const fetchFn = resendAnswering(200, { data: [null, resendEmail('em_1')] });

    const { emails } = await listReceivedEmails(fetchFn, 're_key');

    expect(emails.map((email) => email.id)).toEqual(['em_1']);
  });

  it.each([401, 403])('reports a key Resend refuses with %i', async (status) => {
    await expect(listReceivedEmails(resendAnswering(status), 're_key')).rejects.toThrow(
      ResendAuthError
    );
  });

  it('reports an outage as something other than a refused key', async () => {
    await expect(listReceivedEmails(resendAnswering(503, 'down'), 're_key')).rejects.toThrow(
      'Resend answered 503'
    );
  });

  it('reports a body without an email list as something other than a refused key', async () => {
    await expect(
      listReceivedEmails(resendAnswering(200, { object: 'error' }), 're_key')
    ).rejects.toThrow('no email list');
  });
});

describe('listReceivedEmails with Resend inboxes', () => {
  const INBOX = '/inboxes/support%40cuewise.app/threads';
  const inboxes = { '/inboxes': { body: { data: [resendInbox('support@cuewise.app')] } } };
  const noPause = async () => {};

  it('leaves out threads already read in Resend', async () => {
    const fetchFn = resendRoutes({
      ...inboxes,
      [INBOX]: {
        body: { data: [resendThread('th_read', { read: true }), resendThread('th_new')] },
      },
    });

    const { emails } = await listReceivedEmails(fetchFn, 're_key', undefined, noPause);

    expect(emails.map((email) => email.id.split(':')[0])).toEqual(['th_new']);
  });

  it('asks Resend for unread threads only', async () => {
    const fetchFn = resendRoutes(inboxes);

    await listReceivedEmails(fetchFn, 're_key', undefined, noPause);

    const url = new URL(fetchFn.mock.calls.at(-1)?.[0] ?? '');
    expect(url.searchParams.get('read')).toBe('false');
  });

  it('totals the unread threads Resend reports for each inbox', async () => {
    const fetchFn = resendRoutes({
      '/inboxes': {
        body: { data: [resendInbox('a@cuewise.app', 30), resendInbox('b@cuewise.app', 4)] },
      },
    });

    const { unread } = await listReceivedEmails(fetchFn, 're_key', undefined, noPause);

    expect(unread).toEqual({ count: 34, more: false });
  });

  it('says there may be more unread mail when some inboxes are not read', async () => {
    const fetchFn = resendRoutes({
      '/inboxes': { body: { data: [resendInbox('a@cuewise.app', 1)], has_more: true } },
    });

    const { unread } = await listReceivedEmails(fetchFn, 're_key', undefined, noPause);

    expect(unread).toEqual({ count: 1, more: true });
  });

  it('reports no unread total for an account without inboxes', async () => {
    const { unread } = await listReceivedEmails(resendRoutes({}), 're_key');

    expect(unread).toBeNull();
  });

  it('links each thread to its conversation in the dashboard', async () => {
    const fetchFn = resendRoutes({
      ...inboxes,
      [INBOX]: { body: { data: [resendThread('th_1')] } },
    });

    expect((await listReceivedEmails(fetchFn, 're_key')).emails).toEqual([
      {
        id: `th_1:${Date.parse('2026-12-05T12:00:00.000Z')}`,
        sender: 'th_1@example.com',
        subject: 'Subject th_1',
        receivedAt: Date.parse('2026-12-05T12:00:00.000Z'),
        url: 'https://resend.com/inboxes/support@cuewise.app/th_1',
        to: 'support@cuewise.app',
        threadId: 'th_1',
      },
    ]);
  });

  it('counts a reply in a known thread as a new email', async () => {
    const first = resendRoutes({ ...inboxes, [INBOX]: { body: { data: [resendThread('th_1')] } } });
    const replied = resendRoutes({
      ...inboxes,
      [INBOX]: {
        body: { data: [resendThread('th_1', { received_at: '2026-12-05T13:00:00.000Z' })] },
      },
    });

    const {
      emails: [before],
    } = await listReceivedEmails(first, 're_key', undefined, noPause);
    const {
      emails: [after],
    } = await listReceivedEmails(replied, 're_key', undefined, noPause);

    expect(after?.id).not.toBe(before?.id);
  });

  it('puts the newest thread first across inboxes', async () => {
    const fetchFn = resendRoutes({
      '/inboxes': { body: { data: [resendInbox('a@cuewise.app'), resendInbox('b@cuewise.app')] } },
      '/inboxes/a%40cuewise.app/threads': { body: { data: [resendThread('old')] } },
      '/inboxes/b%40cuewise.app/threads': {
        body: { data: [resendThread('new', { received_at: '2026-12-05T14:00:00.000Z' })] },
      },
    });

    const { emails } = await listReceivedEmails(fetchFn, 're_key', undefined, noPause);

    expect(emails.map((email) => email.subject)).toEqual(['Subject new', 'Subject old']);
  });

  it('reads the received list when the account has no inboxes', async () => {
    const fetchFn = resendRoutes({
      '/emails/receiving': { body: { data: [resendEmail('em_1')] } },
    });

    const {
      emails: [email],
    } = await listReceivedEmails(fetchFn, 're_key');

    expect(email?.id).toBe('em_1');
  });

  it('pauses between Resend requests to stay under its per-second limit', async () => {
    const fetchFn = resendRoutes({
      '/inboxes': { body: { data: [resendInbox('a@cuewise.app'), resendInbox('b@cuewise.app')] } },
    });
    const pause = vi.fn(async () => {});

    await listReceivedEmails(fetchFn, 're_key', undefined, pause);

    expect(pause.mock.calls).toEqual([[500], [500]]);
  });

  it('reports a failing thread list as an outage', async () => {
    const fetchFn = resendRoutes({
      ...inboxes,
      [INBOX]: { status: 500, body: 'down' },
      '/emails/receiving': { body: { data: [resendEmail('em_1')] } },
    });

    await expect(listReceivedEmails(fetchFn, 're_key', undefined, noPause)).rejects.toBeInstanceOf(
      ProviderUnavailableError
    );
  });

  it('reports a rate-limited inbox list as an outage', async () => {
    const fetchFn = resendRoutes({
      '/inboxes': { status: 429, body: { name: 'rate_limit_exceeded' } },
      '/emails/receiving': { body: { data: [resendEmail('em_1')] } },
    });

    await expect(listReceivedEmails(fetchFn, 're_key')).rejects.toBeInstanceOf(
      ProviderUnavailableError
    );
  });

  it('falls back to the received list when a thread list is refused', async () => {
    const fetchFn = resendRoutes({
      ...inboxes,
      [INBOX]: { status: 404, body: { name: 'not_found' } },
      '/emails/receiving': { body: { data: [resendEmail('em_1')] } },
    });

    const {
      emails: [email],
    } = await listReceivedEmails(fetchFn, 're_key', undefined, noPause);

    expect(email?.id).toBe('em_1');
  });

  it('leaves judging the key to the received list when an inbox endpoint refuses', async () => {
    const fetchFn = resendRoutes({
      '/inboxes': { status: 403, body: { name: 'restricted' } },
      '/emails/receiving': { body: { data: [resendEmail('em_1')] } },
    });

    expect((await listReceivedEmails(fetchFn, 're_key')).emails).toHaveLength(1);
  });
});
