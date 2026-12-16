import { configurePlatform, getStorage } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fakeSource,
  NOW,
  notice,
  poller,
  seedUncheckedInbox,
  watchingEntry,
} from './__fixtures__/inbox.fixtures';
import { INBOX_RECENT_KEPT, inboxStateKey, markInboxReauth, pollInboxes } from './inbox-watcher';
import {
  type CountedInbox,
  countInboxes,
  emptyInboxNote,
  hasMoreMail,
  type InboxWidgetEntry,
  inboxEmailAction,
  mailCountLabel,
  markInboxSeen,
  newestReceivedAt,
  offerInboxWidget,
  readInboxSeen,
  readInboxWidget,
  requestInboxCheck,
  totalMail,
  type WatchingInboxEntry,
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
    source.list.mockResolvedValue({
      kind: 'emails',
      emails: [],
      unread: null,
      address: 'kes@example.com',
    });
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
      unread: null,
      emails: [notice('e1')],
      address: 'kes@example.com',
    });

    await pollInboxes(poller([source]).deps);

    expect(await readInboxWidget()).toEqual([
      expect.objectContaining({ address: 'kes@example.com' }),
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
    await seedUncheckedInbox();

    expect(await readInboxWidget()).toEqual([
      expect.objectContaining({ status: 'watching', checking: true }),
    ]);
  });

  it('says it is still checking when the saved state predates unread totals', async () => {
    offerInboxWidget([fakeSource([])]);
    await getStorage().set(
      inboxStateKey('resend'),
      { status: 'watching', links: {}, newestAt: NOW, recent: [notice('e1')] },
      'local'
    );

    expect(await readInboxWidget()).toEqual([expect.objectContaining({ checking: true })]);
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
    unread: null,
    emails: ages.map((minutes, index) =>
      notice(`${id}-${index}`, { receivedAt: NOW - minutes * 60_000 })
    ),
  };
}

function counted(overrides: Partial<WatchingInboxEntry> = {}): CountedInbox {
  const [inbox] = countInboxes([watchingEntry(overrides)], 0, 'unread');
  expect(inbox).toBeDefined();
  return inbox;
}

describe('hasMoreMail', () => {
  it('is true for unread mail past the rows the watcher kept', () => {
    expect(hasMoreMail(counted({ unread: { count: 15, more: false } }), 3)).toBe(true);
  });

  it('is false when every email has a row', () => {
    const inbox = counted({ emails: [notice('e1')], unread: { count: 1, more: false } });

    expect(hasMoreMail(inbox, 3)).toBe(false);
  });
});

describe('emptyInboxNote', () => {
  it('says nothing while unread mail remains past the cleared rows', () => {
    expect(emptyInboxNote(counted({ unread: { count: 15, more: false } }), false)).toBeNull();
  });

  it('says nothing for an inbox with mail to list', () => {
    expect(emptyInboxNote(counted({ emails: [notice('e1')] }), false)).toBeNull();
  });

  it('says no new mail for a checked inbox with none', () => {
    expect(emptyInboxNote(counted(), false)).toBe('No new mail');
  });

  it('says checking while the first check runs', () => {
    expect(emptyInboxNote(counted({ checking: true }), true)).toBe('Checking for mail…');
  });

  it('says not checked yet once a first check ends without saving mail', () => {
    expect(emptyInboxNote(counted({ checking: true }), false)).toBe('Not checked yet');
  });
});

describe('totalMail', () => {
  const seenAt = NOW - 30 * 60_000;

  it('counts emails newer than seenAt across inboxes', () => {
    const entries = [watching('gmail', [5, 10, 60]), watching('resend', [1])];

    expect(totalMail(countInboxes(entries, seenAt, 'new'))).toEqual({
      count: 3,
      more: false,
      kind: 'new',
    });
  });

  it('flags more once new mail fills what the watcher keeps', () => {
    const minutes = Array.from({ length: INBOX_RECENT_KEPT }, (_, i) => i + 1);

    expect(totalMail(countInboxes([watching('resend', minutes)], seenAt, 'new'))).toEqual({
      count: INBOX_RECENT_KEPT,
      more: true,
      kind: 'new',
    });
  });

  it('does not flag more when fewer than the kept emails are all new', () => {
    expect(totalMail(countInboxes([watching('resend', [1, 2, 3])], seenAt, 'new'))).toEqual({
      count: 3,
      more: false,
      kind: 'new',
    });
  });

  it('ignores inboxes that are not connected', () => {
    const entries: InboxWidgetEntry[] = [
      { source: fakeSource(null), status: 'not-connected', reauth: true },
    ];

    expect(totalMail(countInboxes(entries, seenAt, 'new'))).toEqual({
      count: 0,
      more: false,
      kind: 'new',
    });
  });
});

describe('counting all unread mail', () => {
  const unreadGmail = watchingEntry({
    emails: [notice('g1')],
    unread: { count: 20, more: true },
  });

  it('keeps counting mail that was already seen', () => {
    expect(totalMail(countInboxes([unreadGmail], NOW, 'unread'))).toEqual({
      count: 20,
      more: true,
      kind: 'unread',
    });
  });

  it('counts only new mail in an inbox that reports no unread total', () => {
    const entries = [unreadGmail, watching('resend', [5, 60])];

    expect(totalMail(countInboxes(entries, NOW - 30 * 60_000, 'unread')).count).toBe(21);
  });

  it('marks seen mail as unread', () => {
    const [inbox] = countInboxes([unreadGmail], NOW, 'unread');

    expect([...(inbox?.marked ?? [])]).toEqual(['g1']);
  });

  it('ignores the unread total while counting new mail', () => {
    expect(totalMail(countInboxes([unreadGmail], NOW, 'new')).count).toBe(0);
  });

  it('names what it counted', () => {
    expect(mailCountLabel({ count: 20, more: true, kind: 'unread' })).toBe('20+ unread');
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

    expect(totalMail(countInboxes(await readInboxWidget(), seenAt, 'new'))).toEqual({
      count: 0,
      more: false,
      kind: 'new',
    });
  });

  it('counts mail that arrives after connecting', async () => {
    expect(totalMail(countInboxes(await connectThenReceive(), seenAt, 'new'))).toEqual({
      count: 1,
      more: false,
      kind: 'new',
    });
  });

  it('marks only mail that arrived after connecting as unseen', async () => {
    const [inbox] = countInboxes(await connectThenReceive(), seenAt, 'new');

    expect([...(inbox?.marked ?? [])]).toEqual(['new']);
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
      unread: null,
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
      unread: null,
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
      unread: null,
      emails: [thread],
    };

    expect(inboxEmailAction(entry, thread)).toBeUndefined();
  });
});
