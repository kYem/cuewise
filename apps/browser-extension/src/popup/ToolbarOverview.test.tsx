import { respondToReminder } from '@cuewise/app/reminder-notifications';
import {
  markInboxSeen,
  readInboxSeenAt,
  useReminderPromptStore,
} from '@cuewise/app/toolbar-overview';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  email,
  GMAIL,
  NOW,
  offerInboxes,
  RESEND,
  seedInbox,
} from '../inbox/__fixtures__/inbox-state.fixtures';
import { fired, noPrompts, WATER } from './__fixtures__/overview.fixtures';
import { ToolbarOverview } from './ToolbarOverview';

vi.mock('@cuewise/app/reminder-notifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cuewise/app/reminder-notifications')>()),
  respondToReminder: vi.fn(async () => {
    useReminderPromptStore.setState({ prompts: [] });
    return true;
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  noPrompts();
  offerInboxes(GMAIL, RESEND);
});

describe('ToolbarOverview', () => {
  it('lists up to three new emails per inbox, with a link to the rest', async () => {
    await seedInbox(
      'gmail',
      [1, 2, 3, 4, 5].map((m) => email(`g${m}`, m))
    );
    await markInboxSeen(NOW - 60 * 60_000);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const gmail = await screen.findByRole('region', { name: /Gmail/ });
    expect(within(gmail).getAllByRole('link', { name: /Subject g/ })).toHaveLength(3);
    expect(within(gmail).getByText('5+ new')).toBeInTheDocument();
    expect(within(gmail).getByRole('link', { name: 'More in Gmail' })).toHaveAttribute(
      'href',
      GMAIL.listUrl
    );
  });

  it('keeps seen mail listed, marking only the new as new', async () => {
    await seedInbox('gmail', [email('fresh', 1), email('old', 30)]);
    await markInboxSeen(NOW - 10 * 60_000);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(await screen.findByRole('link', { name: /^New:.*Subject fresh/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Subject old/ })).not.toHaveAccessibleName(/^New:/);
    expect(screen.getByText('1 new')).toBeInTheDocument();
  });

  it('marks the mail seen once it is shown', async () => {
    await seedInbox('resend', [email('r1', 1)]);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    await screen.findByRole('link', { name: /Subject r1/ });
    await vi.waitFor(async () => expect(await readInboxSeenAt()).toBe(NOW - 60_000));
  });

  it('says all clear with nothing due and no new mail', async () => {
    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(await screen.findByText('All clear')).toBeInTheDocument();
    expect(screen.getByText('No new mail or reminders due')).toBeInTheDocument();
  });

  it('collapses a snoozed reminder to a line saying until when', async () => {
    await fired(WATER);
    render(<ToolbarOverview onCapture={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Snooze 15 minutes' }));

    expect(respondToReminder).toHaveBeenCalledWith('r-water', expect.any(Number), 15);
    expect(await screen.findByText(/snoozed until/)).toHaveTextContent('Time to drink water');
    expect(screen.queryByRole('button', { name: 'Snooze 15 minutes' })).not.toBeInTheDocument();
  });

  it('opens capture from the plus button', async () => {
    const onCapture = vi.fn();
    render(<ToolbarOverview onCapture={onCapture} />);

    await userEvent.click(screen.getByRole('button', { name: 'Save a concept or quote' }));

    expect(onCapture).toHaveBeenCalledOnce();
  });
});
