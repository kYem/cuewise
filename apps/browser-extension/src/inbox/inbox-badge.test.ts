import { INBOX_SEEN_KEY, markInboxSeen } from '@cuewise/app/toolbar-overview';
import { getStorage, type KeyValueStore } from '@cuewise/shared';
import { setSettingsPatch } from '@cuewise/storage';
import type { MockChromeStorageEvent } from '@cuewise/test-utils/mocks';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  email,
  GMAIL,
  NOW,
  offerInboxes,
  RESEND,
  seedInbox,
} from './__fixtures__/inbox-state.fixtures';
import { badgeText, updateInboxBadge, watchInboxBadge } from './inbox-badge';

const action = {
  setBadgeText: vi.fn(async () => {}),
  setBadgeBackgroundColor: vi.fn(async () => {}),
};

/** Answers only the seen-time read; the settings read goes through. */
function failSeenRead(answer: Awaited<ReturnType<KeyValueStore['getMany']>>): void {
  const storage = getStorage();
  const getMany = storage.getMany.bind(storage);
  vi.spyOn(storage, 'getMany').mockImplementation(async (keys, area) =>
    keys.includes(INBOX_SEEN_KEY) ? answer : getMany(keys, area)
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  Object.assign(chrome, { action });
  offerInboxes(GMAIL, RESEND);
});

describe('badgeText', () => {
  it.each([
    [{ count: 0, more: false }, ''],
    [{ count: 3, more: false }, '3'],
    [{ count: 5, more: true }, '5+'],
    [{ count: 120, more: false }, '99+'],
  ])('shows %o as %j', (count, text) => {
    expect(badgeText(count)).toBe(text);
  });
});

describe('updateInboxBadge', () => {
  it('counts new mail across inboxes', async () => {
    await seedInbox('gmail', [email('g1', 2), email('g2', 5)]);
    await seedInbox('resend', [email('r1', 1)]);
    await markInboxSeen(NOW - 10 * 60_000);

    await updateInboxBadge();

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '3' });
  });

  it('counts mail already there at first look as seen', async () => {
    await seedInbox('gmail', [email('g1', 2), email('g2', 5)]);

    await updateInboxBadge();

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '' });
  });

  it('counts mail arriving after a first look at an empty inbox', async () => {
    await updateInboxBadge();

    await seedInbox('gmail', [{ ...email('g1', 0), receivedAt: Date.now() + 60_000 }]);
    await updateInboxBadge();

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '1' });
  });

  it('leaves the badge and seen time alone when the seen read fails', async () => {
    await seedInbox('gmail', [email('g1', 2)]);
    failSeenRead(null);

    await expect(updateInboxBadge()).rejects.toThrow('last seen');

    expect(action.setBadgeText).not.toHaveBeenCalled();
    expect(await getStorage().get(INBOX_SEEN_KEY, 'local')).toBeNull();
  });

  it('replaces an unreadable seen time on the next look', async () => {
    await seedInbox('gmail', [email('g1', 2)]);
    failSeenRead({ [INBOX_SEEN_KEY]: { readable: false } });

    await updateInboxBadge();

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '' });
    expect(await getStorage().get(INBOX_SEEN_KEY, 'local')).toBeGreaterThan(0);
  });

  it('clears once the mail is seen', async () => {
    await seedInbox('gmail', [email('g1', 2)]);
    await markInboxSeen(NOW);

    await updateInboxBadge();

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '' });
  });
});

describe('counting all unread mail', () => {
  it('keeps the count after the mail is seen', async () => {
    await seedInbox('gmail', [email('g1', 2)], undefined, { count: 12, more: false });
    await setSettingsPatch({ inboxCounts: 'unread' });
    await markInboxSeen(NOW);

    await updateInboxBadge();

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '12' });
  });
});

describe('watchInboxBadge', () => {
  it('updates when the count setting changes', async () => {
    await seedInbox('gmail', [email('g1', 2)], undefined, { count: 1, more: false });
    await markInboxSeen(NOW);
    await watchInboxBadge([GMAIL, RESEND]);

    await setSettingsPatch({ inboxCounts: 'unread' });
    (chrome.storage.onChanged as unknown as MockChromeStorageEvent).fire(
      { 'settings.inboxCounts': { newValue: 'unread' } },
      'local'
    );

    await vi.waitFor(() => expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '1' }));
  });

  it('updates when mail is marked seen elsewhere', async () => {
    await markInboxSeen(NOW - 10 * 60_000);
    await seedInbox('gmail', [email('g1', 2)]);
    await watchInboxBadge([GMAIL, RESEND]);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '1' });

    await markInboxSeen(NOW);
    (chrome.storage.onChanged as unknown as MockChromeStorageEvent).fire(
      { inboxWidgetSeenAt: { newValue: NOW } },
      'local'
    );

    await vi.waitFor(() => expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '' }));
  });

  it('updates when a poll saves new mail', async () => {
    await markInboxSeen(NOW - 10 * 60_000);
    await watchInboxBadge([GMAIL, RESEND]);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '' });

    await seedInbox('resend', [email('r1', 1), email('r2', 2)]);
    (chrome.storage.onChanged as unknown as MockChromeStorageEvent).fire(
      { 'inboxWatch:resend': { newValue: {} } },
      'local'
    );

    await vi.waitFor(() => expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '2' }));
  });

  it.each([
    ['synced storage', { 'inboxWatch:gmail': { newValue: {} } }, 'sync'],
    ['an unrelated key', { settings: { newValue: {} } }, 'local'],
  ])('ignores a change to %s', async (_name, changes, area) => {
    await watchInboxBadge([GMAIL, RESEND]);
    action.setBadgeText.mockClear();

    (chrome.storage.onChanged as unknown as MockChromeStorageEvent).fire(changes, area);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(action.setBadgeText).not.toHaveBeenCalled();
  });

  it('keeps updating after a failed update', async () => {
    await markInboxSeen(NOW - 10 * 60_000);
    action.setBadgeText.mockRejectedValueOnce(new Error('no tab'));
    await watchInboxBadge([GMAIL, RESEND]);

    await seedInbox('gmail', [email('g1', 1)]);
    await watchInboxBadge([GMAIL, RESEND]);

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '1' });
  });
});
