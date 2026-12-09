import { configurePlatform } from '@cuewise/shared';
import { LocalStorageKeyValueStore } from '@cuewise/storage';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { fakeSource, seedUncheckedInbox } from '../inbox/__fixtures__/inbox.fixtures';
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
