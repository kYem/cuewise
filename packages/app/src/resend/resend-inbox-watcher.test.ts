import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeScheduler, NOW, notice, poller } from './__fixtures__/resend-inbox.fixtures';
import {
  armResendInboxPoll,
  isResendInboxNotification,
  pollResendInbox,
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

  it('leaves reminder notifications alone', () => {
    expect(isResendInboxNotification('reminder-r1')).toBe(false);
  });
});

describe('armResendInboxPoll', () => {
  it('wakes in a minute while the user is active', async () => {
    const scheduler = fakeScheduler();

    await armResendInboxPoll(scheduler, true, () => NOW);

    expect(scheduler.scheduleAt).toHaveBeenCalledWith('resend-inbox-poll', new Date(NOW + 60_000));
  });

  it('wakes in fifteen minutes while the user is idle', async () => {
    const scheduler = fakeScheduler();

    await armResendInboxPoll(scheduler, false, () => NOW);

    expect(scheduler.scheduleAt).toHaveBeenCalledWith(
      'resend-inbox-poll',
      new Date(NOW + 15 * 60_000)
    );
  });
});
