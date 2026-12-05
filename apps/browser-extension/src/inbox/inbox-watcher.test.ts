import { describe, expect, it } from 'vitest';
import { NOW, notice, watcher } from './__fixtures__/inbox-watcher.fixtures';
import { inboxNotificationUrl, isInboxNotification, pollInbox } from './inbox-watcher';

describe('pollInbox', () => {
  it('records the existing feed on the first poll without notifying', async () => {
    const { deps, notifier, state } = watcher([notice('em_1')]);

    await pollInbox(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
    expect(state()?.seen).toEqual(['em_1']);
  });

  it('notifies once per new email with sender and subject', async () => {
    const { deps, notifier } = watcher([notice('em_2'), notice('em_1')], {
      seen: ['em_1'],
      links: {},
    });

    await pollInbox(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'inbox:em_2',
      title: 'em_2@example.com',
      body: 'Subject em_2',
    });
  });

  it('does not notify an email already seen', async () => {
    const { deps, notifier } = watcher([notice('em_1')], { seen: ['em_1'], links: {} });

    await pollInbox(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('folds a burst of new emails into one summary', async () => {
    const feed = ['em_5', 'em_4', 'em_3', 'em_2'].map((id) => notice(id, { sender: 'Ada' }));
    const { deps, notifier } = watcher(feed, { seen: [], links: {} });

    await pollInbox(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'inbox:summary',
      title: '4 new emails in Resend',
      body: 'Ada',
    });
  });

  it('backs off for a day when the account is not served the feed', async () => {
    const { deps, listInboxEmails } = watcher(null);

    await pollInbox(deps);
    await pollInbox(deps);

    expect(listInboxEmails).toHaveBeenCalledTimes(1);
  });

  it('treats the first poll after a back-off as a fresh baseline', async () => {
    const { deps, notifier } = watcher([notice('em_1')], {
      seen: [],
      links: {},
      idleUntil: NOW - 1,
    });

    await pollInbox(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });
});

describe('inbox notification clicks', () => {
  it('opens the email the notification announced', () => {
    const state = { seen: ['em_1'], links: { 'inbox:em_1': 'https://resend.com/x/em_1' } };

    expect(inboxNotificationUrl('inbox:em_1', state)).toBe('https://resend.com/x/em_1');
  });

  it('opens the receiving list for the summary notification', () => {
    expect(inboxNotificationUrl('inbox:summary', undefined)).toBe(
      'https://resend.com/emails/receiving'
    );
  });

  it('leaves reminder notifications alone', () => {
    expect(isInboxNotification('reminder-r1')).toBe(false);
  });
});
