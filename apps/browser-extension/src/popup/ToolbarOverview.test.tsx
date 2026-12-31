import { respondToReminder } from '@cuewise/app/reminder-notifications';
import {
  markInboxSeen,
  offerInboxWidget,
  readInboxSeen,
  readInboxSeenAt,
  useReminderPromptStore,
} from '@cuewise/app/toolbar-overview';
import { getStorage } from '@cuewise/shared';
import { getReminders } from '@cuewise/storage';
import type { MockChromeStorageEvent } from '@cuewise/test-utils/mocks';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  email,
  GMAIL,
  NOW,
  offerInboxes,
  RESEND,
  seedInbox,
  seedUncheckedInbox,
} from '../inbox/__fixtures__/inbox-state.fixtures';
import {
  fired,
  LOCAL_BUILD_LABEL,
  noPrompts,
  STRETCH,
  WATER,
} from './__fixtures__/overview.fixtures';
import { ToolbarOverview } from './ToolbarOverview';

vi.mock('@cuewise/storage', async (importOriginal) => {
  const original = await importOriginal<typeof import('@cuewise/storage')>();
  return { ...original, getReminders: vi.fn(original.getReminders) };
});
vi.mock('@cuewise/app/reminder-notifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cuewise/app/reminder-notifications')>()),
  respondToReminder: vi.fn(async () => {
    useReminderPromptStore.setState({ prompts: [] });
    return true;
  }),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  const actual = await vi.importActual<typeof import('@cuewise/storage')>('@cuewise/storage');
  vi.mocked(getReminders).mockImplementation(actual.getReminders);
  noPrompts();
  offerInboxes(GMAIL, RESEND);
});

describe('ToolbarOverview', () => {
  it('lists up to three new emails per inbox, with a link to the rest', async () => {
    await seedInbox(
      'gmail',
      [1, 2, 3, 4, 5, 6].map((m) => email(`g${m}`, m))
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

  it('names the connected account on an empty inbox line', async () => {
    await seedInbox('gmail', [], 'kes@example.com');

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const gmail = await screen.findByRole('region', { name: /Gmail/ });
    expect(within(gmail).getByText('kes@example.com')).toBeInTheDocument();
  });

  it('says no new mail only on the inbox that is empty', async () => {
    await seedInbox('gmail', [email('g1', 1)]);
    await seedInbox('resend', []);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const resend = await screen.findByRole('region', { name: /Resend/ });
    expect(within(resend).getByText('No new mail')).toBeInTheDocument();
    const gmail = screen.getByRole('region', { name: /Gmail/ });
    expect(within(gmail).queryByText('No new mail')).not.toBeInTheDocument();
  });

  it('marks the mail seen once it is shown', async () => {
    await seedInbox('resend', [email('r1', 1)]);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    await screen.findByRole('link', { name: /Subject r1/ });
    await vi.waitFor(async () => expect(await readInboxSeenAt()).toBe(NOW - 60_000));
  });

  it('never moves the seen point back', async () => {
    await seedInbox('gmail', [email('g1', 30)]);
    await markInboxSeen(NOW);

    render(<ToolbarOverview onCapture={vi.fn()} />);
    await screen.findByRole('link', { name: /Subject g1/ });

    await vi.waitFor(async () => expect(await readInboxSeenAt()).toBe(NOW));
  });

  it('still lists the mail when the seen time cannot be read', async () => {
    await seedInbox('gmail', [email('g1', 1)]);
    const getMany = vi.spyOn(getStorage(), 'getMany').mockResolvedValueOnce(null);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const row = await screen.findByRole('link', { name: /Subject g1/ });
    expect(row).not.toHaveAccessibleName(/^New:/);
    getMany.mockRestore();
    expect(await readInboxSeen()).toBeNull();
  });

  it('keeps a watched inbox line when it has no mail', async () => {
    await seedInbox('gmail', []);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const gmail = await screen.findByRole('region', { name: /Gmail/ });
    expect(within(gmail).getByText('No new mail')).toBeInTheDocument();
  });

  it('opens an empty Gmail inbox in the account it names', async () => {
    await seedInbox('gmail', [], 'kes@example.com');

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const gmail = await screen.findByRole('region', { name: /Gmail/ });
    expect(within(gmail).getByRole('link', { name: /Gmail/ })).toHaveAttribute(
      'href',
      'https://mail.google.com/mail/?authuser=kes%40example.com#inbox'
    );
  });

  it('opens an empty Resend inbox', async () => {
    await seedInbox('resend', []);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const resend = await screen.findByRole('region', { name: /Resend/ });
    expect(within(resend).getByRole('link', { name: /Resend/ })).toHaveAttribute(
      'href',
      RESEND.listUrl
    );
  });

  it('says all clear under an empty inbox line, naming only the reminders', async () => {
    await seedInbox('gmail', []);

    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(await screen.findByText('All clear')).toBeInTheDocument();
    expect(screen.getByText('No reminders due')).toBeInTheDocument();
  });

  it('says an inbox is being checked, not empty, before its first check', async () => {
    offerInboxWidget([GMAIL, RESEND], () => new Promise<void>(() => {}));
    await seedUncheckedInbox('gmail');

    render(<ToolbarOverview onCapture={vi.fn()} />);

    const gmail = await screen.findByRole('region', { name: /Gmail/ });
    expect(within(gmail).getByText('Checking for mail…')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('All clear')).not.toBeInTheDocument();
  });

  it('says no new mail once a first check finds none', async () => {
    offerInboxWidget([GMAIL, RESEND], () => seedInbox('gmail', []));
    await seedUncheckedInbox('gmail');

    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(await screen.findByText('All clear')).toBeInTheDocument();
    const gmail = screen.getByRole('region', { name: /Gmail/ });
    expect(within(gmail).getByText('No new mail')).toBeInTheDocument();
  });

  it('says an inbox is not checked yet, not empty, when its first check saves nothing', async () => {
    offerInboxWidget([GMAIL, RESEND], async () => {});
    await seedUncheckedInbox('gmail');

    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(await screen.findByText('All clear')).toBeInTheDocument();
    const gmail = screen.getByRole('region', { name: /Gmail/ });
    expect(within(gmail).getByText('Not checked yet')).toBeInTheDocument();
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

  it('shows a failed answer instead of dropping it', async () => {
    vi.mocked(respondToReminder).mockResolvedValueOnce(false);
    await fired(WATER);
    render(<ToolbarOverview onCapture={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Done' }));

    expect(await screen.findByText(/Could not update the reminder/)).toHaveAttribute(
      'role',
      'alert'
    );
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  it('clears a reminder marked done without a snoozed line', async () => {
    await fired(WATER);
    render(<ToolbarOverview onCapture={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Done' }));

    expect(await screen.findByText('All clear')).toBeInTheDocument();
    expect(screen.queryByText(/snoozed until/)).not.toBeInTheDocument();
  });

  it('asks to reconnect an inbox instead of saying all clear', async () => {
    await getStorage().set(
      'inboxWatch:gmail',
      { status: 'not-connected', until: NOW, reauth: true },
      'local'
    );

    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(
      await screen.findByText('Gmail needs reconnecting in Cuewise settings')
    ).toBeInTheDocument();
    expect(screen.queryByText('All clear')).not.toBeInTheDocument();
  });

  it('says what failed to load instead of all clear', async () => {
    useReminderPromptStore.setState({
      initialize: async () => {
        throw new Error('storage unavailable');
      },
    });

    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    expect(screen.queryByText('All clear')).not.toBeInTheDocument();
  });

  it.each([
    [
      'the reminder prompts',
      (gate: Promise<void>) => useReminderPromptStore.setState({ initialize: () => gate }),
    ],
    [
      'the reminders',
      (gate: Promise<void>) =>
        vi.mocked(getReminders).mockImplementation(() => gate.then(() => [])),
    ],
  ])('waits for %s before saying all clear', async (_name, stall) => {
    let release = () => {};
    stall(
      new Promise<void>((resolve) => {
        release = resolve;
      })
    );
    render(<ToolbarOverview onCapture={vi.fn()} />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('All clear')).not.toBeInTheDocument();

    release();

    expect(await screen.findByText('All clear')).toBeInTheDocument();
  });

  it('drops a failed answer once that reminder is answered elsewhere', async () => {
    vi.mocked(respondToReminder).mockResolvedValueOnce(false);
    await fired(WATER, STRETCH);
    render(<ToolbarOverview onCapture={vi.fn()} />);
    const water = await screen.findByRole('region', { name: WATER.text });
    await userEvent.click(within(water).getByRole('button', { name: 'Done' }));
    await screen.findByText(/Could not update the reminder/);

    act(() =>
      useReminderPromptStore.setState({
        prompts: useReminderPromptStore.getState().prompts.filter((p) => p.reminderId !== WATER.id),
      })
    );

    expect(await screen.findByRole('region', { name: STRETCH.text })).toBeInTheDocument();
    expect(screen.queryByText(/Could not update the reminder/)).not.toBeInTheDocument();
  });

  it('hides the snoozed line while that reminder is due again', async () => {
    await fired(WATER);
    render(<ToolbarOverview onCapture={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Snooze 5 minutes' }));
    await screen.findByText(/snoozed until/);

    await act(() => fired(WATER));

    expect(await screen.findByRole('button', { name: 'Snooze 15 minutes' })).toBeInTheDocument();
    expect(screen.queryByText(/snoozed until/)).not.toBeInTheDocument();
  });

  it('keeps one snoozed line for a reminder snoozed twice', async () => {
    await fired(WATER);
    render(<ToolbarOverview onCapture={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Snooze 5 minutes' }));
    await screen.findByText(/snoozed until/);
    await act(() => fired(WATER));

    await userEvent.click(await screen.findByRole('button', { name: 'Snooze 15 minutes' }));

    expect(await screen.findAllByText(/snoozed until/)).toHaveLength(1);
  });

  it('checks now from the refresh button and lists what the check saved', async () => {
    offerInboxWidget([GMAIL, RESEND], () => seedInbox('gmail', [email('fresh', 1)]));
    render(<ToolbarOverview onCapture={vi.fn()} />);
    await screen.findByText('All clear');

    await userEvent.click(screen.getByRole('button', { name: 'Check for new mail' }));

    expect(await screen.findByRole('link', { name: /Subject fresh/ })).toBeInTheDocument();
  });

  it('checks right away when an inbox has not been checked yet', async () => {
    const check = vi.fn(() => seedInbox('gmail', [email('first', 1)]));
    offerInboxWidget([GMAIL, RESEND], check);
    await seedUncheckedInbox('gmail');

    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(await screen.findByRole('link', { name: /Subject first/ })).toBeInTheDocument();
    expect(check).toHaveBeenCalledOnce();
  });

  it('shows mail a background check saves while the popup is open', async () => {
    render(<ToolbarOverview onCapture={vi.fn()} />);
    await screen.findByText('All clear');

    await seedInbox('resend', [email('late', 1)]);
    act(() =>
      (chrome.storage.onChanged as unknown as MockChromeStorageEvent).fire(
        { 'inboxWatch:resend': { newValue: {} } },
        'local'
      )
    );

    expect(await screen.findByRole('link', { name: /Subject late/ })).toBeInTheDocument();
  });

  it.each([
    ['at Inbox when an inbox is offered', [GMAIL], 'index.html#settings/inbox'],
    ['at the start when no inbox is offered', [], 'index.html#settings'],
  ])('opens Cuewise settings %s', async (_name, sources, path) => {
    offerInboxWidget(sources);
    const create = vi.fn(async () => ({}));
    Object.assign(chrome, {
      tabs: { ...chrome.tabs, create },
      runtime: {
        ...chrome.runtime,
        getURL: (path: string) => `chrome-extension://cuewise/${path}`,
      },
    });
    render(<ToolbarOverview onCapture={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Open Cuewise settings' }));

    expect(create).toHaveBeenCalledWith({ url: `chrome-extension://cuewise/${path}` });
  });

  it('offers to reload when the build allows it', async () => {
    const reload = vi.fn();
    render(
      <ToolbarOverview onCapture={vi.fn()} localBuild={{ reload, label: LOCAL_BUILD_LABEL }} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Reload extension' }));

    expect(reload).toHaveBeenCalledOnce();
  });

  it('shows which commit a local build came from', () => {
    render(
      <ToolbarOverview
        onCapture={vi.fn()}
        localBuild={{ reload: vi.fn(), label: LOCAL_BUILD_LABEL }}
      />
    );

    expect(screen.getByText(LOCAL_BUILD_LABEL)).toBeInTheDocument();
  });

  it('has no reload link otherwise', () => {
    render(<ToolbarOverview onCapture={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Reload extension' })).not.toBeInTheDocument();
  });
});

describe('ToolbarOverview email actions', () => {
  function actingResend() {
    const act = vi.fn(async () => {});
    offerInboxWidget([{ ...RESEND, act }]);
    return act;
  }

  it('marks a Resend thread read from its row and drops the row', async () => {
    const act = actingResend();
    await seedInbox('resend', [
      email('r1', 1, { threadId: 'th_r1' }),
      email('r2', 2, { threadId: 'th_r2' }),
    ]);
    render(<ToolbarOverview onCapture={vi.fn()} />);
    const row = (await screen.findByRole('link', { name: /Subject r1/ })).closest('li');
    if (row === null) {
      throw new Error('expected a list row');
    }

    await userEvent.click(within(row).getByRole('button', { name: 'Mark read' }));

    expect(act).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'r1' }), 'read');
    await vi.waitFor(() =>
      expect(screen.queryByRole('link', { name: /Subject r1/ })).not.toBeInTheDocument()
    );
    expect(screen.getByRole('link', { name: /Subject r2/ })).toBeInTheDocument();
  });

  it('deletes a Resend thread from its row', async () => {
    const act = actingResend();
    await seedInbox('resend', [email('r1', 1, { threadId: 'th_r1' })]);
    render(<ToolbarOverview onCapture={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    expect(act).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'r1' }), 'trash');
  });

  it('shows no actions on mail outside a thread', async () => {
    actingResend();
    await seedInbox('resend', [email('r1', 1)]);
    render(<ToolbarOverview onCapture={vi.fn()} />);

    await screen.findByRole('link', { name: /Subject r1/ });

    expect(screen.queryByRole('button', { name: 'Mark read' })).not.toBeInTheDocument();
  });
});
