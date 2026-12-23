// @vitest-environment jsdom
import { configurePlatform, getStorage } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fakeSource,
  inboxRecentIds,
  NOW,
  notice,
  poller,
  seedUncheckedInbox,
  watchingEntry,
} from './__fixtures__/inbox.fixtures';
import { INBOX_COUNT_MAX, inboxStateKey, markInboxReauth, pollInboxes } from './inbox-watcher';
import {
  countNewMail,
  emptyInboxNote,
  type InboxWidgetEntry,
  inboxEmailAction,
  isUnseenEmail,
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

  it('keeps the account address the provider reports', async () => {
    const source = fakeSource([]);
    source.list.mockResolvedValue({ kind: 'emails', emails: [], address: 'kes@example.com' });
    offerInboxWidget([source]);
    await pollInboxes(poller([source]).deps);

    expect(await readInboxWidget()).toEqual([
      expect.objectContaining({ status: 'watching', address: 'kes@example.com' }),
    ]);
  });

  it('saves the account address even when the mail has not changed', async () => {
    const source = fakeSource([notice('e1')]);
    offerInboxWidget([source]);
    await pollInboxes(poller([source]).deps);
    source.list.mockResolvedValue({
      kind: 'emails',
      emails: [notice('e1')],
      address: 'kes@example.com',
    });

    await pollInboxes(poller([source]).deps);

    expect(await readInboxWidget()).toEqual([
      expect.objectContaining({ address: 'kes@example.com' }),
    ]);
  });

  it('keeps one email past the highest count', async () => {
    const source = fakeSource(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => notice(id)));
    offerInboxWidget([source]);
    await pollInboxes(poller([source]).deps);

    const [entry] = await readInboxWidget();

    expect(entry?.status === 'watching' && entry.emails).toHaveLength(INBOX_COUNT_MAX + 1);
  });

  it('fills in an email an older version did not keep', async () => {
    const feed = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => notice(id));
    const source = fakeSource(feed);
    offerInboxWidget([source]);
    await getStorage().set(
      inboxStateKey('resend'),
      {
        status: 'watching',
        links: Object.fromEntries(feed.map(({ id, url }) => [id, url])),
        newestAt: NOW,
        recent: feed.slice(0, 5),
      },
      'local'
    );

    await pollInboxes(poller([source]).deps);

    expect(await inboxRecentIds('resend')).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('says it is still checking when the saved state predates the email list', async () => {
    const source = fakeSource([]);
    offerInboxWidget([source]);
    localStorage.clear();
    await seedUncheckedInbox();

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

describe('emptyInboxNote', () => {
  it('says nothing for an inbox with mail to list', () => {
    expect(emptyInboxNote(watchingEntry({ emails: [notice('e1')] }), false)).toBeNull();
  });

  it('says no new mail for a checked inbox with none', () => {
    expect(emptyInboxNote(watchingEntry(), false)).toBe('No new mail');
  });

  it('says checking while the first check runs', () => {
    expect(emptyInboxNote(watchingEntry({ checking: true }), true)).toBe('Checking for mail…');
  });

  it('says not checked yet once a first check ends without saving mail', () => {
    expect(emptyInboxNote(watchingEntry({ checking: true }), false)).toBe('Not checked yet');
  });
});

describe('countNewMail', () => {
  const seenAt = NOW - 30 * 60_000;

  it('counts emails newer than seenAt across inboxes', () => {
    const entries = [watching('gmail', [5, 10, 60]), watching('resend', [1])];

    expect(countNewMail(entries, seenAt, 'new')).toEqual({ count: 3, more: false });
  });

  it('shows the highest count and more for an inbox past it', () => {
    const minutes = Array.from({ length: INBOX_COUNT_MAX + 1 }, (_, i) => i + 1);

    expect(countNewMail([watching('resend', minutes)], seenAt, 'new')).toEqual({
      count: INBOX_COUNT_MAX,
      more: true,
    });
  });

  it('counts exactly the highest count without more', () => {
    expect(countNewMail([watching('resend', [1, 2, 3, 4, 5])], seenAt, 'new')).toEqual({
      count: INBOX_COUNT_MAX,
      more: false,
    });
  });

  it('ignores inboxes that are not connected', () => {
    const entries: InboxWidgetEntry[] = [
      { source: fakeSource(null), status: 'not-connected', reauth: true },
    ];

    expect(countNewMail(entries, seenAt, 'new')).toEqual({ count: 0, more: false });
  });
});

describe('counting all unread mail', () => {
  it('counts mail that was already seen', () => {
    const entries = [watching('gmail', [5, 10, 60])];

    expect(countNewMail(entries, NOW, 'unread')).toEqual({ count: 3, more: false });
  });

  it('counts mail that was there before connecting', () => {
    const entries = [watchingEntry({ emails: [notice('e1')], baselineAt: NOW })];

    expect(countNewMail(entries, 0, 'unread').count).toBe(1);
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

describe('new mail after connecting', () => {
  const seenAt = NOW - 60 * 60_000;
  const old = notice('old', { receivedAt: NOW - 5 * 60_000 });

  async function connectThenReceive(): Promise<InboxWidgetEntry[]> {
    await pollInboxes(poller([fakeSource([old])]).deps);
    const source = fakeSource([notice('new', { receivedAt: NOW }), old]);
    offerInboxWidget([source]);
    await pollInboxes(poller([source]).deps);
    return readInboxWidget();
  }

  it('does not count the mail an inbox already held when it was connected', async () => {
    const source = fakeSource([old]);
    offerInboxWidget([source]);
    await pollInboxes(poller([source]).deps);

    expect(countNewMail(await readInboxWidget(), seenAt, 'new')).toEqual({ count: 0, more: false });
  });

  it('counts mail that arrives after connecting', async () => {
    expect(countNewMail(await connectThenReceive(), seenAt, 'new')).toEqual({
      count: 1,
      more: false,
    });
  });

  it('marks only mail that arrived after connecting as unseen', async () => {
    const [entry] = await connectThenReceive();
    if (entry?.status !== 'watching') {
      throw new Error('expected a watched inbox');
    }

    expect(
      entry.emails
        .filter((email) => isUnseenEmail(entry, email, seenAt, 'new'))
        .map((email) => email.id)
    ).toEqual(['new']);
  });
});

describe('inboxEmailAction', () => {
  const thread = notice('th_1:1', { threadId: 'th_1' });

  it('offers actions on a thread from an inbox that can act', () => {
    const source = fakeSource([]);
    const entry: InboxWidgetEntry = {
      source,
      status: 'watching',
      checking: false,
      emails: [thread],
    };

    expect(inboxEmailAction(entry, thread)).toBeTypeOf('function');
  });

  it('offers none on an email outside a thread', () => {
    const loose = notice('em_1');
    const entry: InboxWidgetEntry = {
      source: fakeSource([]),
      status: 'watching',
      checking: false,
      emails: [loose],
    };

    expect(inboxEmailAction(entry, loose)).toBeUndefined();
  });

  it('offers none from an inbox that cannot act', () => {
    const { act: _act, ...readOnly } = fakeSource([]);
    const entry: InboxWidgetEntry = {
      source: readOnly,
      status: 'watching',
      checking: false,
      emails: [thread],
    };

    expect(inboxEmailAction(entry, thread)).toBeUndefined();
  });
});
