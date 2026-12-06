import { markInboxSeen } from '@cuewise/app/toolbar-overview';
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

beforeEach(() => {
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

  it('clears once the mail is seen', async () => {
    await seedInbox('gmail', [email('g1', 2)]);
    await markInboxSeen(NOW);

    await updateInboxBadge();

    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: '' });
  });
});

describe('watchInboxBadge', () => {
  it('updates when mail is marked seen elsewhere', async () => {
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

  it('ignores changes to synced storage', async () => {
    await watchInboxBadge([GMAIL, RESEND]);
    action.setBadgeText.mockClear();

    (chrome.storage.onChanged as unknown as MockChromeStorageEvent).fire(
      { inboxWidgetSeenAt: { newValue: NOW } },
      'sync'
    );

    expect(action.setBadgeText).not.toHaveBeenCalled();
  });
});
