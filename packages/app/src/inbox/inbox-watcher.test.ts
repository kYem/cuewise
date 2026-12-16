import { configurePlatform, getStorage } from '@cuewise/shared';
import { LocalStorageKeyValueStore, setSettingsPatch } from '@cuewise/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fakeSource,
  inboxRecentIds,
  inboxUnread,
  NOW,
  notice,
  poller,
  watchHarness,
} from './__fixtures__/inbox.fixtures';
import {
  actOnInboxEmail,
  INBOX_WAKE_ID,
  inboxNeedsReauth,
  inboxNotificationUrl,
  isInboxNotification,
  pollInboxes,
  resetInboxWatch,
} from './inbox-watcher';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
});

describe('pollInboxes', () => {
  it('records the existing inbox on the first poll without notifying', async () => {
    const { deps, notifier } = poller([fakeSource([notice('em_1')])]);

    await pollInboxes(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('notifies once per new email with sender and subject', async () => {
    await pollInboxes(poller([fakeSource([notice('em_1')])]).deps);
    const { deps, notifier } = poller([fakeSource([notice('em_2'), notice('em_1')])]);

    await pollInboxes(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'inbox:resend:em_2',
      title: 'em_2@example.com',
      body: 'Subject em_2',
    });
  });

  it('folds a burst of new emails from one inbox into one summary', async () => {
    await pollInboxes(poller([fakeSource([])]).deps);
    const feed = ['em_4', 'em_3', 'em_2', 'em_1'].map((id) => notice(id, { sender: 'Ada' }));
    const { deps, notifier } = poller([fakeSource(feed)]);

    await pollInboxes(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'inbox:resend:summary',
      title: '4 new emails in Resend',
      body: 'Ada',
    });
  });

  it('names each inbox in a summary that spans several', async () => {
    await pollInboxes(poller([fakeSource([]), fakeSource([], 'gmail', 'Gmail')]).deps);
    const resend = fakeSource([
      notice('em_2', { sender: 'Ada' }),
      notice('em_1', { sender: 'Ada' }),
    ]);
    const gmail = fakeSource(
      [notice('g_2', { sender: 'Bo' }), notice('g_1', { sender: 'Cy' })],
      'gmail',
      'Gmail'
    );
    const { deps, notifier } = poller([resend, gmail]);

    await pollInboxes(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'inbox:summary',
      title: '4 new emails',
      body: 'Resend: Ada. Gmail: Cy, Bo',
    });
  });

  it('does not restore an inbox that was reset while its poll ran', async () => {
    await pollInboxes(poller([fakeSource([notice('em_1')])]).deps);
    const source = fakeSource([]);
    source.list.mockImplementation(async () => {
      await resetInboxWatch('resend');
      return { kind: 'emails', emails: [notice('em_2'), notice('em_1')], unread: null };
    });

    await pollInboxes(poller([source]).deps);

    expect(await inboxRecentIds('resend')).toEqual([]);
  });

  it('saves thread ids a server newer than the saved list adds', async () => {
    await pollInboxes(poller([fakeSource([notice('em_1')])]).deps);

    await pollInboxes(poller([fakeSource([notice('em_1', { threadId: 'th_1' })])]).deps);

    const state = await getStorage().get<{ recent?: { threadId?: string }[] }>(
      'inboxWatch:resend',
      'local'
    );
    expect(state?.recent?.[0]?.threadId).toBe('th_1');
  });

  it('drops an email acted on from the inbox list', async () => {
    const source = fakeSource([notice('em_2'), notice('em_1')]);
    await pollInboxes(poller([source]).deps);

    await actOnInboxEmail(source, 'em_2', 'read');

    expect(source.act).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'em_2' }),
      'read'
    );
    expect(await inboxRecentIds('resend')).toEqual(['em_1']);
  });

  it('takes an email acted on off the unread total', async () => {
    const source = fakeSource([]);
    source.list.mockResolvedValue({
      kind: 'emails',
      emails: [notice('em_2'), notice('em_1')],
      unread: { count: 2, more: false },
    });
    await pollInboxes(poller([source]).deps);

    await actOnInboxEmail(source, 'em_2', 'read');

    expect(await inboxUnread('resend')).toEqual({ count: 1, more: false });
  });

  it('saves the unread total when the listed mail has not changed', async () => {
    const source = fakeSource([notice('em_1')]);
    await pollInboxes(poller([source]).deps);
    source.list.mockResolvedValue({
      kind: 'emails',
      emails: [notice('em_1')],
      unread: { count: 1, more: false },
    });

    await pollInboxes(poller([source]).deps);

    expect(await inboxUnread('resend')).toEqual({ count: 1, more: false });
  });

  it('keeps the email listed when the action fails', async () => {
    const source = fakeSource([notice('em_1')]);
    await pollInboxes(poller([source]).deps);
    source.act.mockRejectedValue(new Error('offline'));

    await expect(actOnInboxEmail(source, 'em_1', 'trash')).rejects.toThrow('offline');
    expect(await inboxRecentIds('resend')).toEqual(['em_1']);
  });

  it('keeps polling the other inboxes when one fails', async () => {
    const gmail = fakeSource([notice('g_1')], 'gmail', 'Gmail');
    await pollInboxes(poller([fakeSource([]), fakeSource([], 'gmail', 'Gmail')]).deps);
    const broken = fakeSource([]);
    broken.list.mockRejectedValue(new Error('offline'));
    const { deps, notifier } = poller([broken, gmail]);

    await pollInboxes(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'inbox:gmail:g_1' })
    );
  });

  it('asks again only after a back-off when nothing is connected', async () => {
    await pollInboxes(poller([fakeSource(null)]).deps);
    const source = fakeSource([notice('em_1')]);

    await pollInboxes(poller([source], NOW + 60_000).deps);

    expect(source.list).not.toHaveBeenCalled();
  });

  it('polls straight away after a connect clears the back-off', async () => {
    await pollInboxes(poller([fakeSource(null)]).deps);
    await resetInboxWatch('resend');
    const source = fakeSource([notice('em_1')]);

    await pollInboxes(poller([source], NOW + 60_000).deps);

    expect(source.list).toHaveBeenCalledOnce();
  });

  it('does not announce an older email that re-enters the feed', async () => {
    await pollInboxes(poller([fakeSource([notice('em_2', { receivedAt: NOW })])]).deps);
    const older = notice('em_1', { receivedAt: NOW - 60_000 });
    const { deps, notifier } = poller([fakeSource([older])]);

    await pollInboxes(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('tells the user once when an inbox needs connecting again', async () => {
    const source = fakeSource([]);
    source.list.mockResolvedValue({ kind: 'reauth' });
    const { deps, notifier } = poller([source]);

    await pollInboxes(deps);

    expect(notifier.notify).toHaveBeenCalledExactlyOnceWith({
      id: 'inbox:resend:reauth',
      title: 'Resend needs you',
      body: 'Connect again.',
    });
  });

  it('remembers that an inbox needs connecting again after the provider stops saying so', async () => {
    const source = fakeSource(null);
    source.list.mockResolvedValueOnce({ kind: 'reauth' });
    await pollInboxes(poller([source]).deps);
    const { deps, notifier } = poller([source], NOW + 60 * 60_000);

    await pollInboxes(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
    expect(await inboxNeedsReauth('resend')).toBe(true);
  });

  it('does not repeat the reconnect notice while the provider keeps asking', async () => {
    const source = fakeSource([]);
    source.list.mockResolvedValue({ kind: 'reauth' });
    await pollInboxes(poller([source]).deps);
    const { deps, notifier } = poller([source], NOW + 60 * 60_000);

    await pollInboxes(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('forgets the reconnect state once the inbox reads again', async () => {
    const source = fakeSource([notice('em_1')]);
    source.list.mockResolvedValueOnce({ kind: 'reauth' });
    await pollInboxes(poller([source]).deps);

    await pollInboxes(poller([source], NOW + 60 * 60_000).deps);

    expect(await inboxNeedsReauth('resend')).toBe(false);
  });

  it('forgets the reconnect state after a connect from settings', async () => {
    const source = fakeSource([]);
    source.list.mockResolvedValue({ kind: 'reauth' });
    await pollInboxes(poller([source]).deps);

    await resetInboxWatch('resend');

    expect(await inboxNeedsReauth('resend')).toBe(false);
  });

  it('plays the chosen sound once for a poll that announces several emails', async () => {
    await setSettingsPatch({ inboxSound: 'bell' });
    await pollInboxes(poller([fakeSource([])]).deps);
    const chime = vi.fn(async () => {});
    const { deps } = poller([fakeSource([notice('em_2'), notice('em_1')])]);

    await pollInboxes({ ...deps, chime });

    expect(chime).toHaveBeenCalledExactlyOnceWith('bell');
  });

  it('plays the arrival sound when no sound was chosen', async () => {
    await pollInboxes(poller([fakeSource([])]).deps);
    const chime = vi.fn(async () => {});
    const { deps } = poller([fakeSource([notice('em_1')])]);

    await pollInboxes({ ...deps, chime });

    expect(chime).toHaveBeenCalledExactlyOnceWith('arrival');
  });

  it('stays quiet when nothing new arrived', async () => {
    await pollInboxes(poller([fakeSource([notice('em_1')])]).deps);
    const chime = vi.fn(async () => {});

    await pollInboxes({ ...poller([fakeSource([notice('em_1')])]).deps, chime });

    expect(chime).not.toHaveBeenCalled();
  });

  it('stays quiet when the sound is turned off', async () => {
    await setSettingsPatch({ inboxSound: 'none' });
    await pollInboxes(poller([fakeSource([])]).deps);
    const chime = vi.fn(async () => {});
    const { deps, notifier } = poller([fakeSource([notice('em_1')])]);

    await pollInboxes({ ...deps, chime });

    expect(notifier.notify).toHaveBeenCalledOnce();
    expect(chime).not.toHaveBeenCalled();
  });

  it('still notifies when the sound fails', async () => {
    await pollInboxes(poller([fakeSource([])]).deps);
    const { deps, notifier } = poller([fakeSource([notice('em_1')])]);

    await expect(
      pollInboxes({ ...deps, chime: async () => Promise.reject(new Error('no audio')) })
    ).resolves.toBe('read');

    expect(notifier.notify).toHaveBeenCalledOnce();
  });

  it('does not replay the inbox as new after the back-off ends', async () => {
    await pollInboxes(poller([fakeSource(null)]).deps);
    const { deps, notifier } = poller([fakeSource([notice('em_1')])], NOW + 60 * 60_000);

    await pollInboxes(deps);

    expect(notifier.notify).not.toHaveBeenCalled();
  });
});

describe('inbox notification clicks', () => {
  it('opens the email the notification announced', async () => {
    const source = fakeSource([notice('em_1')]);
    await pollInboxes(poller([source]).deps);

    expect(await inboxNotificationUrl('inbox:resend:em_1', [source])).toBe(
      'https://mail.example/em_1'
    );
  });

  it("opens that inbox's list for a one-inbox summary while several are connected", async () => {
    const sources = [fakeSource([]), fakeSource([], 'gmail', 'Gmail')];

    expect(await inboxNotificationUrl('inbox:resend:summary', sources)).toBe(
      'https://resend.example/inbox'
    );
  });

  it('leaves a summary across inboxes to the host', async () => {
    const sources = [fakeSource([]), fakeSource([], 'gmail', 'Gmail')];

    expect(await inboxNotificationUrl('inbox:summary', sources)).toBeNull();
  });

  it('opens the reconnect page for dropped credentials', async () => {
    expect(await inboxNotificationUrl('inbox:resend:reauth', [fakeSource([])])).toBe(
      'https://resend.example/reconnect'
    );
  });

  it('leaves a reconnect with no page of its own to the host', async () => {
    const sources = [fakeSource([], 'gmail', 'Gmail', null)];

    expect(await inboxNotificationUrl('inbox:gmail:reauth', sources)).toBeNull();
  });

  it('leaves reminder notifications alone', () => {
    expect(isInboxNotification('reminder-r1')).toBe(false);
  });
});

describe('startInboxWatch', () => {
  it('wakes in a minute when the user is at the machine', async () => {
    const { watch, lastWake } = watchHarness();

    await watch.pollSoon();

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('does not push a pending wake back when the user returns again', async () => {
    const { watch, clock, lastWake } = watchHarness();
    await watch.pollSoon();

    clock.now = NOW + 30_000;
    await watch.pollSoon();

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('wakes in fifteen minutes after a poll while the user is away', async () => {
    const { fire, source, lastWake } = watchHarness({ isActive: () => false });

    await fire(INBOX_WAKE_ID);

    expect(source.list).toHaveBeenCalledOnce();
    expect(lastWake()).toBe(NOW + 15 * 60_000);
  });

  it('wakes in fifteen minutes while no inbox is connected, even with the user present', async () => {
    const { fire, source, lastWake } = watchHarness();
    source.list.mockResolvedValue({ kind: 'not-connected' });

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 15 * 60_000);
  });

  it('brings a fifteen-minute wake forward when the user returns', async () => {
    const { watch, fire, lastWake } = watchHarness({ isActive: () => false });
    await fire(INBOX_WAKE_ID);

    await watch.pollSoon();

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('brings a far wake forward after a restart while the user is present', async () => {
    const { watch, lastWake } = watchHarness();

    await watch.resume(NOW + 15 * 60_000);

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('keeps a far wake after a restart while the user is away', async () => {
    const { watch, lastWake } = watchHarness({ isActive: () => false });

    await watch.resume(NOW + 15 * 60_000);

    expect(lastWake()).toBeUndefined();
  });

  it('skips a wake during a work session and wakes again when it ends', async () => {
    const { fire, source, lastWake } = watchHarness({ holdUntil: async () => NOW + 20_000 });
    await pollInboxes(poller([source]).deps);
    source.list.mockClear();

    await fire(INBOX_WAKE_ID);

    expect(source.list).not.toHaveBeenCalled();
    expect(lastWake()).toBe(NOW + 20_000);
  });

  it('keeps its usual cadence while a long work session runs', async () => {
    const { fire, lastWake } = watchHarness({ holdUntil: async () => NOW + 25 * 60_000 });

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('keeps its away cadence while a long work session runs', async () => {
    const { fire, lastWake } = watchHarness({
      isActive: () => false,
      holdUntil: async () => NOW + 25 * 60_000,
    });

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 15 * 60_000);
  });

  it('keeps its away cadence during a work session while no inbox is connected', async () => {
    const { fire, source, lastWake } = watchHarness({ holdUntil: async () => NOW + 25 * 60_000 });
    source.list.mockResolvedValue({ kind: 'not-connected' });

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 15 * 60_000);
  });

  it('still plans the next wake when a just-connected inbox fails during a work session', async () => {
    const { fire, source, lastWake } = watchHarness({ holdUntil: async () => NOW + 20_000 });
    source.list.mockRejectedValue(new Error('offline'));

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 20_000);
  });

  it('records a just-connected inbox during a work session without announcing it', async () => {
    const { fire, source, notifier } = watchHarness({ holdUntil: async () => NOW + 20_000 });
    source.list.mockResolvedValue({ kind: 'emails', emails: [notice('em_1')], unread: null });

    await fire(INBOX_WAKE_ID);

    expect(source.list).toHaveBeenCalledOnce();
    expect(notifier.notify).not.toHaveBeenCalled();
    expect(await inboxRecentIds('resend')).toEqual(['em_1']);
  });

  it('polls on request even during a work session', async () => {
    const { watch, source } = watchHarness({ holdUntil: async () => NOW + 20_000 });

    await watch.checkNow();

    expect(source.list).toHaveBeenCalledOnce();
  });

  it('polls on request and plans the next wake', async () => {
    const { watch, source, lastWake } = watchHarness();

    await watch.checkNow();

    expect(source.list).toHaveBeenCalledOnce();
    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('runs one poll for checks that overlap', async () => {
    const { watch, source } = watchHarness();
    await watch.checkNow();

    await Promise.all([watch.checkNow(), watch.checkNow()]);

    expect(source.list).toHaveBeenCalledTimes(2);
  });

  it('still plans a wake for a check that arrives while a poll is stalled', async () => {
    const { fire, source, scheduler } = watchHarness();
    let release = (): void => {};
    source.list.mockReturnValue(
      new Promise((resolve) => {
        release = () => resolve({ kind: 'not-connected' });
      })
    );

    const fired = Promise.all([fire(INBOX_WAKE_ID), fire(INBOX_WAKE_ID)]);

    await vi.waitFor(() => expect(scheduler.scheduleAt).toHaveBeenCalledTimes(2));
    expect(source.list).toHaveBeenCalledOnce();
    release();
    await fired;
  });

  it('retries a minute after a first failed poll', async () => {
    const { fire, source, lastWake } = watchHarness();
    source.list.mockRejectedValueOnce(new Error('offline'));

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('doubles the wait after each failed poll, up to fifteen minutes', async () => {
    const { fire, source, lastWake } = watchHarness();
    source.list.mockRejectedValue(new Error('offline'));
    const waits: number[] = [];

    for (let poll = 0; poll < 6; poll += 1) {
      await fire(INBOX_WAKE_ID);
      waits.push((lastWake() ?? 0) - NOW);
    }

    expect(waits).toEqual([1, 2, 4, 8, 15, 15].map((minutes) => minutes * 60_000));
  });

  it('brings a backed-off retry forward when asked to poll soon', async () => {
    const { watch, fire, source, lastWake } = watchHarness();
    source.list.mockRejectedValue(new Error('offline'));
    for (let poll = 0; poll < 5; poll += 1) {
      await fire(INBOX_WAKE_ID);
    }

    await watch.pollSoon();

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('keeps the doubled wait across a service worker restart', async () => {
    const first = watchHarness();
    first.source.list.mockRejectedValue(new Error('offline'));
    await first.fire(INBOX_WAKE_ID);
    const restarted = watchHarness();
    restarted.source.list.mockRejectedValue(new Error('offline'));

    await restarted.fire(INBOX_WAKE_ID);

    expect(restarted.lastWake()).toBe(NOW + 2 * 60_000);
  });

  it('goes back to a minute once a poll reads again', async () => {
    const { fire, source, lastWake } = watchHarness();
    source.list.mockRejectedValueOnce(new Error('offline'));
    source.list.mockRejectedValueOnce(new Error('offline'));
    await fire(INBOX_WAKE_ID);
    await fire(INBOX_WAKE_ID);
    await fire(INBOX_WAKE_ID);
    source.list.mockRejectedValueOnce(new Error('offline'));

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 60_000);
  });

  it('keeps the away cadence after a failed poll while the user is away', async () => {
    const { fire, source, lastWake } = watchHarness({ isActive: () => false });
    source.list.mockRejectedValueOnce(new Error('offline'));

    await fire(INBOX_WAKE_ID);

    expect(lastWake()).toBe(NOW + 15 * 60_000);
  });

  it('plans a wake before the poll answers, so a stalled poll cannot stop the watch', async () => {
    const { fire, source, lastWake } = watchHarness();
    let release = (): void => {};
    source.list.mockReturnValue(
      new Promise((resolve) => {
        release = () => resolve({ kind: 'not-connected' });
      })
    );

    const fired = fire(INBOX_WAKE_ID);
    await vi.waitFor(() => expect(source.list).toHaveBeenCalled());

    expect(lastWake()).toBe(NOW + 15 * 60_000);
    release();
    await fired;
  });
});
