import { configurePlatform, getStorage } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSource, notice, poller } from './__fixtures__/inbox.fixtures';
import { markInboxReauth, pollInboxes } from './inbox-watcher';
import { offerInboxWidget, readInboxWidget, requestInboxCheck } from './inbox-widget';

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
