import { configurePlatform, getStorage } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSource, NOW, notice, poller } from './__fixtures__/inbox.fixtures';
import { INBOX_RECENT_KEPT, markInboxReauth, pollInboxes } from './inbox-watcher';
import {
  countNewMail,
  type InboxWidgetEntry,
  markInboxSeen,
  newestReceivedAt,
  offerInboxWidget,
  readInboxSeen,
  readInboxWidget,
  requestInboxCheck,
} from './inbox-widget';

beforeEach(() => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
  offerInboxWidget([]);
});

describe('readInboxWidget', () => {
  it('shows the newest emails the watcher saw', async () => {
    const source = fakeSource([notice('e2'), notice('e1')]);
    offerInboxWidget([source]);
    await pollInboxes(poller([source]).deps);

    const [entry] = await readInboxWidget();

    expect(entry?.status === 'watching' && entry.emails.map((email) => email.id)).toEqual([
      'e2',
      'e1',
    ]);
  });

  it('keeps only the newest five', async () => {
    const source = fakeSource(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => notice(id)));
    offerInboxWidget([source]);
    await pollInboxes(poller([source]).deps);

    const [entry] = await readInboxWidget();

    expect(entry?.status === 'watching' && entry.emails).toHaveLength(5);
  });

  it('says it is still checking when the saved state predates the email list', async () => {
    const source = fakeSource([]);
    offerInboxWidget([source]);
    localStorage.clear();
    await getStorage().set(
      'inboxWatch:resend',
      { status: 'watching', links: {}, newestAt: 0 },
      'local'
    );

    expect(await readInboxWidget()).toEqual([
      expect.objectContaining({ status: 'watching', checking: true }),
    ]);
  });

  it('asks the host to check when requested', async () => {
    const check = vi.fn(async () => {});
    offerInboxWidget([fakeSource([])], check);

    await requestInboxCheck();

    expect(check).toHaveBeenCalledOnce();
  });

  it('reads an inbox the watcher has not polled as not connected', async () => {
    offerInboxWidget([fakeSource([])]);

    expect(await readInboxWidget()).toEqual([
      expect.objectContaining({ status: 'not-connected', reauth: false }),
    ]);
  });

  it('says when the provider dropped the credentials', async () => {
    offerInboxWidget([fakeSource([])]);
    await markInboxReauth('resend');

    expect(await readInboxWidget()).toEqual([
      expect.objectContaining({ status: 'not-connected', reauth: true }),
    ]);
  });
});

function watching(id: 'gmail' | 'resend', ages: number[]): InboxWidgetEntry {
  return {
    source: fakeSource([], id),
    status: 'watching',
    checking: false,
    emails: ages.map((minutes, index) =>
      notice(`${id}-${index}`, { receivedAt: NOW - minutes * 60_000 })
    ),
  };
}

describe('countNewMail', () => {
  const seenAt = NOW - 30 * 60_000;

  it('counts emails newer than seenAt across inboxes', () => {
    const entries = [watching('gmail', [5, 10, 60]), watching('resend', [1])];

    expect(countNewMail(entries, seenAt)).toEqual({ count: 3, more: false });
  });

  it('flags more once new mail fills what the watcher keeps', () => {
    const minutes = Array.from({ length: INBOX_RECENT_KEPT }, (_, i) => i + 1);

    expect(countNewMail([watching('resend', minutes)], seenAt)).toEqual({
      count: INBOX_RECENT_KEPT,
      more: true,
    });
  });

  it('does not flag more when fewer than the kept emails are all new', () => {
    expect(countNewMail([watching('resend', [1, 2, 3])], seenAt)).toEqual({
      count: 3,
      more: false,
    });
  });

  it('ignores inboxes that are not connected', () => {
    const entries: InboxWidgetEntry[] = [
      { source: fakeSource(null), status: 'not-connected', reauth: true },
    ];

    expect(countNewMail(entries, seenAt)).toEqual({ count: 0, more: false });
  });
});

describe('newestReceivedAt', () => {
  it('is the latest email across inboxes', () => {
    const entries = [watching('gmail', [10]), watching('resend', [2])];

    expect(newestReceivedAt(entries)).toBe(NOW - 2 * 60_000);
  });
});
describe('markInboxSeen', () => {
  it('records nothing for a look at no mail', async () => {
    await markInboxSeen(0);

    expect(await readInboxSeen()).toBeNull();
  });

  it('rejects when the write fails', async () => {
    vi.spyOn(getStorage(), 'set').mockResolvedValueOnce({ success: false } as never);

    await expect(markInboxSeen(NOW)).rejects.toThrow('last seen');
  });
});

describe('readInboxSeen', () => {
  it('rejects when the stored value cannot be read', async () => {
    vi.spyOn(getStorage(), 'getMany').mockResolvedValueOnce(null);

    await expect(readInboxSeen()).rejects.toThrow('last seen');
  });
});
