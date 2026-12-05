import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  NOW,
  notice,
  poller,
  rejectingPoller,
  watchHarness,
} from './__fixtures__/resend-inbox.fixtures';
import {
  isResendInboxNotification,
  pollResendInbox,
  RESEND_INBOX_WAKE_ID,
  resendInboxNotificationUrl,
  resetResendInboxWatch,
} from './resend-inbox-watcher';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('pollResendInbox', () => {
  it('records the existing inbox on the first poll without notifying', async () => {
    const { deps, notifier } = poller([notice('em_1')]);

    await pollResendInbox(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('notifies once per new email with sender and subject', async () => {
    await pollResendInbox(poller([notice('em_1')]).deps);
    const { deps, notifier } = poller([notice('em_2'), notice('em_1')]);

    await pollResendInbox(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'resend-inbox:em_2',
      title: 'em_2@example.com',
      body: 'Subject em_2',
    });
  });

  it('folds a burst of new emails into one summary', async () => {
    await pollResendInbox(poller([]).deps);
    const feed = ['em_4', 'em_3', 'em_2', 'em_1'].map((id) => notice(id, { sender: 'Ada' }));
    const { deps, notifier } = poller(feed);

    await pollResendInbox(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'resend-inbox:summary',
      title: '4 new emails in Resend',
      body: 'Ada',
    });
  });

  it('asks again only after a back-off when no key is stored', async () => {
    await pollResendInbox(poller(null).deps);
    const { deps, api } = poller([notice('em_1')], NOW + 60_000);

    await pollResendInbox(deps);

    expect(api.listResendEmails).not.toHaveBeenCalled();
  });

  it('polls straight away after a connect clears the back-off', async () => {
    await pollResendInbox(poller(null).deps);
    await resetResendInboxWatch();
    const { deps, api } = poller([notice('em_1')], NOW + 60_000);

    await pollResendInbox(deps);

    expect(api.listResendEmails).toHaveBeenCalledOnce();
  });

  it('does not announce an older email that re-enters the feed', async () => {
    await pollResendInbox(poller([notice('em_2', { receivedAt: NOW })]).deps);
    const older = notice('em_1', { receivedAt: NOW - 60_000 });
    const { deps, notifier } = poller([older]);

    await pollResendInbox(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('tells the user once when Resend stops accepting the key', async () => {
    const { deps, notifier } = rejectingPoller('provider_reauth_required');

    await pollResendInbox(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'resend-inbox:reauth' })
    );
  });

  it('backs off quietly while there is no Cuewise session', async () => {
    const signedOut = rejectingPoller('invalid_token');
    await pollResendInbox(signedOut.deps);
    const { deps, api } = poller([notice('em_1')], NOW + 60_000);

    await pollResendInbox(deps);

    expect(signedOut.notifier.notify).not.toHaveBeenCalled();
    expect(api.listResendEmails).not.toHaveBeenCalled();
  });

  it('does not replay the inbox as new after the back-off ends', async () => {
    await pollResendInbox(poller(null).deps);
    const { deps, notifier } = poller([notice('em_1')], NOW + 60 * 60_000);

    await pollResendInbox(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });
});

describe('Resend inbox notification clicks', () => {
  it('opens the email the notification announced', async () => {
    await pollResendInbox(poller([notice('em_1')]).deps);

    expect(await resendInboxNotificationUrl('resend-inbox:em_1')).toBe(
      'https://resend.com/emails/receiving/em_1'
    );
  });

  it('opens the receiving list for the summary', async () => {
    expect(await resendInboxNotificationUrl('resend-inbox:summary')).toBe(
      'https://resend.com/emails/receiving'
    );
  });

  it('opens the API keys page for a dropped key', async () => {
    expect(await resendInboxNotificationUrl('resend-inbox:reauth')).toBe(
      'https://resend.com/api-keys'
    );
  });

  it('leaves reminder notifications alone', () => {
    expect(isResendInboxNotification('reminder-r1')).toBe(false);
  });
});

describe('startResendInboxWatch', () => {
  it('wakes in a minute when the user is at the machine', async () => {
    const { watch, lastWake } = watchHarness();

    await watch.userActive();

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('does not push a pending wake back when the user returns again', async () => {
    const { watch, clock, lastWake } = watchHarness();
    await watch.userActive();

    clock.now = NOW + 30_000;
    await watch.userActive();

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('wakes in fifteen minutes after a poll while the user is away', async () => {
    const { fire, api, lastWake } = watchHarness({ isActive: () => false });

    await fire(RESEND_INBOX_WAKE_ID);

    expect(api.listResendEmails).toHaveBeenCalledOnce();
    expect(lastWake()).toBe(NOW + 15 * 60_000);
  });

  it('brings a fifteen-minute wake forward when the user returns', async () => {
    const { watch, fire, lastWake } = watchHarness({ isActive: () => false });
    await fire(RESEND_INBOX_WAKE_ID);

    await watch.userActive();

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('keeps waking after a failed poll', async () => {
    const { fire, api, lastWake } = watchHarness();
    api.listResendEmails.mockRejectedValueOnce(new Error('offline'));

    await fire(RESEND_INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 60_000);
  });
});
