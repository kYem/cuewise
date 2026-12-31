import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  fakeSource,
  notice,
  seedInbox,
  seedUncheckedInbox,
} from '../inbox/__fixtures__/inbox.fixtures';
import { offerInboxWidget } from '../inbox/inbox-widget';
import { InboxWidget } from './InboxWidget';

beforeEach(async () => {
  localStorage.clear();
  configurePlatform({ storage: new LocalStorageKeyValueStore() });
  await seedUncheckedInbox();
});

it('says checking while opening it retries a first check that saved nothing', async () => {
  const check = vi
    .fn<() => Promise<void>>()
    .mockResolvedValueOnce()
    .mockReturnValue(new Promise<void>(() => {}));
  offerInboxWidget([fakeSource([])], check);
  render(<InboxWidget onOpenSettings={vi.fn()} />);
  await vi.waitFor(() => expect(check).toHaveBeenCalledOnce());

  await userEvent.click(screen.getByRole('button', { name: /^Inbox/ }));

  expect(await screen.findByText('Checking for mail…')).toBeInTheDocument();
  expect(screen.queryByText('Not checked yet')).not.toBeInTheDocument();
});

it('keeps saying checking while another check is still running', async () => {
  let finishFirst = () => {};
  const check = vi
    .fn<() => Promise<void>>()
    .mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishFirst = resolve;
      })
    )
    .mockReturnValue(new Promise<void>(() => {}));
  offerInboxWidget([fakeSource([])], check);
  render(<InboxWidget onOpenSettings={vi.fn()} />);
  await vi.waitFor(() => expect(check).toHaveBeenCalledOnce());
  await userEvent.click(screen.getByRole('button', { name: /^Inbox/ }));
  await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(2));

  finishFirst();

  expect(await screen.findByText('Checking for mail…')).toBeInTheDocument();
  expect(screen.queryByText('Not checked yet')).not.toBeInTheDocument();
});

const GMAIL_URL = 'https://mail.google.com/mail/?authuser=me%40example.com#inbox';
const RESEND_URL = 'https://resend.example/inbox';

async function openInbox(): Promise<void> {
  render(<InboxWidget onOpenSettings={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: /^Inbox/ }));
}

it.each([
  ['there is no new mail', [], [], /Gmail.*No new mail/, /Resend.*No new mail/],
  ['there is mail', [notice('a')], [notice('b')], /^Gmail/, /^Resend/],
])(
  'opens each connected inbox from its heading when %s',
  async (_case, gmail, resend, gmailLink, resendLink) => {
    await seedInbox('gmail', gmail, 'me@example.com');
    await seedInbox('resend', resend);
    offerInboxWidget([fakeSource([], 'gmail', 'Gmail'), fakeSource([])]);

    await openInbox();

    expect(await screen.findByRole('link', { name: gmailLink })).toHaveAttribute('href', GMAIL_URL);
    expect(screen.getByRole('link', { name: resendLink })).toHaveAttribute('href', RESEND_URL);
  }
);

it.each([
  ['its name in the title', /^Resend$/],
  ['its empty row', /^Resend: ?No new mail$/],
])('opens the only connected inbox from %s', async (_case, name) => {
  await seedInbox('resend', []);
  offerInboxWidget([fakeSource([])]);

  await openInbox();

  expect(await screen.findByRole('link', { name })).toHaveAttribute('href', RESEND_URL);
});
