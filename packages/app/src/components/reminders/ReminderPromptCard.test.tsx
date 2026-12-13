import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REMINDER_DONE_BUTTON,
  REMINDER_SNOOZE_BUTTON,
  respondToReminder,
} from '../../services/reminder-notifications';
import { removeReminderPrompt } from '../../services/reminder-prompts';
import { useReminderPromptStore } from '../../stores/reminder-prompt-store';
import { useReminderStore } from '../../stores/reminder-store';
import { useToastStore } from '../../stores/toast-store';
import {
  firedReminders,
  missedReminders,
  nudge,
  setTabVisibility,
  stretch,
  water,
} from '../__fixtures__/reminder-prompt-card.fixtures';
import { livePrompts, ReminderPromptBody, ReminderPromptCard } from './ReminderPromptCard';

vi.mock('../../services/reminder-notifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/reminder-notifications')>()),
  respondToReminder: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../services/reminder-prompts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/reminder-prompts')>()),
  removeReminderPrompt: vi.fn(() => Promise.resolve(true)),
}));
const respond = vi.mocked(respondToReminder);
const removePrompt = vi.mocked(removeReminderPrompt);

beforeEach(() => {
  vi.clearAllMocks();
  setTabVisibility('visible');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ReminderPromptCard', () => {
  it('shows the reminder that fired', () => {
    firedReminders(stretch);

    render(<ReminderPromptCard />);

    expect(screen.getByRole('region', { name: 'Stretch' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Stretch');
  });

  it('names the cadence of a recurring reminder', () => {
    firedReminders(water);

    render(<ReminderPromptCard />);

    expect(screen.getByRole('alert')).toHaveTextContent('daily');
  });

  it('shows one card at a time, the oldest prompt first', () => {
    firedReminders(water, stretch);

    render(<ReminderPromptCard />);

    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Drink water');
  });

  it('stays out of a background tab, and appears once the tab is shown', () => {
    setTabVisibility('hidden');
    firedReminders(stretch);
    render(<ReminderPromptCard />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    act(() => setTabVisibility('visible'));

    expect(screen.getByRole('alert')).toHaveTextContent('Stretch');
  });

  it('steps aside for a one-off while the bell panel lists it', () => {
    firedReminders(stretch);

    render(<ReminderPromptCard panelOpen />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stays for a recurring reminder, which the open panel shows only as upcoming', () => {
    firedReminders(water);

    render(<ReminderPromptCard panelOpen />);

    expect(screen.getByRole('alert')).toHaveTextContent('Drink water');
  });

  it('lapses once the reminder was answered or moved somewhere else', () => {
    firedReminders(water);
    useReminderStore.setState({
      reminders: [{ ...water, dueDate: '2030-01-01T09:00:00.000Z' }],
    });

    render(<ReminderPromptCard />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lapses for a reminder paused since it fired', () => {
    firedReminders(water);
    useReminderStore.setState({ reminders: [{ ...water, paused: true }] });

    render(<ReminderPromptCard />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('answers Done the way the notification does', async () => {
    firedReminders(stretch);
    render(<ReminderPromptCard />);

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(respond).toHaveBeenCalledWith('r1', REMINDER_DONE_BUTTON);
  });

  it('snoozes by the length picked', async () => {
    firedReminders(stretch);
    render(<ReminderPromptCard />);

    await userEvent.click(screen.getByRole('button', { name: 'Snooze 15 minutes' }));

    expect(respond).toHaveBeenCalledWith('r1', REMINDER_SNOOZE_BUTTON, 15);
  });

  it('takes no second answer while the first is still saving', async () => {
    respond.mockImplementationOnce(() => new Promise(() => {}));
    firedReminders(stretch);
    render(<ReminderPromptCard />);

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(screen.getByRole('button', { name: 'Snooze 5 minutes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Dismiss reminder' })).toBeDisabled();
  });

  it('says so when the answer could not be saved', async () => {
    respond.mockResolvedValueOnce(false);
    const error = vi.spyOn(useToastStore.getState(), 'error');
    firedReminders(stretch);
    render(<ReminderPromptCard />);

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(error).toHaveBeenCalledWith('Could not update the reminder. Please try again.');
  });

  it('dismisses the card without answering the reminder', async () => {
    firedReminders(stretch);
    render(<ReminderPromptCard />);

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss reminder' }));

    expect(removePrompt).toHaveBeenCalledWith('r1');
    expect(respond).not.toHaveBeenCalled();
  });

  it('dismisses on Escape from inside the card, and keeps that Escape from a modal behind it', () => {
    const modalEscape = vi.fn();
    document.addEventListener('keydown', modalEscape);
    firedReminders(stretch);
    render(<ReminderPromptCard />);

    fireEvent.keyDown(screen.getByRole('button', { name: 'Done' }), { key: 'Escape' });

    expect(removePrompt).toHaveBeenCalledWith('r1');
    expect(modalEscape).not.toHaveBeenCalled();
    document.removeEventListener('keydown', modalEscape);
  });
});

describe('ReminderPromptCard after time away', () => {
  it('marks a one-off that came due while away as missed, without the alert glow', () => {
    missedReminders(stretch);

    render(<ReminderPromptCard />);

    expect(screen.getByRole('alert')).toHaveTextContent('Missed ·');
    expect(screen.getByRole('region', { name: 'Stretch' })).not.toHaveClass('reminder-glow-pulse');
  });

  it('keeps the glow for a reminder that just came due', () => {
    firedReminders(stretch);

    render(<ReminderPromptCard />);

    expect(screen.getByRole('alert')).not.toHaveTextContent('Missed');
    expect(screen.getByRole('region', { name: 'Stretch' })).toHaveClass('reminder-glow-pulse');
  });

  it('skips an interval nudge that came due while away, since the next one is close', () => {
    missedReminders(nudge);

    render(<ReminderPromptCard />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps a missed daily reminder, whose next occurrence is a day away', () => {
    missedReminders(water);

    render(<ReminderPromptCard />);

    expect(screen.getByRole('alert')).toHaveTextContent('Missed ·');
  });

  it('shows the missed one-off behind a skipped interval nudge', () => {
    missedReminders(nudge, stretch);

    render(<ReminderPromptCard />);

    expect(screen.getByRole('alert')).toHaveTextContent('Stretch');
  });
});

describe('livePrompts', () => {
  it('skips a prompt whose reminder was answered and keeps the ones after it', () => {
    firedReminders(water, stretch, { ...stretch, id: 'r3', text: 'Call Mum' });
    useReminderStore.setState({
      reminders: useReminderStore
        .getState()
        .reminders.map((r) => (r.id === 'r1' ? { ...r, completed: true } : r)),
    });

    const live = livePrompts(
      useReminderPromptStore.getState().prompts,
      useReminderStore.getState().reminders
    );

    expect(live.map(({ reminder }) => reminder.text)).toEqual(['Drink water', 'Call Mum']);
  });

  it('returns every live prompt in stored order', () => {
    firedReminders(water, stretch);

    const live = livePrompts(
      useReminderPromptStore.getState().prompts,
      useReminderStore.getState().reminders
    );

    expect(live.map(({ reminder }) => reminder.text)).toEqual(['Drink water', 'Stretch']);
  });
});

function firstLivePrompt() {
  const [shown] = livePrompts(
    useReminderPromptStore.getState().prompts,
    useReminderStore.getState().reminders
  );
  if (shown === undefined) {
    throw new Error('Expected a live prompt');
  }
  return shown;
}

describe('ReminderPromptBody', () => {
  it('reports a snooze with its minutes once it is saved', async () => {
    firedReminders(stretch);
    const shown = firstLivePrompt();
    const onAnswered = vi.fn();
    render(<ReminderPromptBody {...shown} onAnswered={onAnswered} />);

    await userEvent.click(screen.getByRole('button', { name: 'Snooze 15 minutes' }));

    expect(respond).toHaveBeenCalledWith('r1', REMINDER_SNOOZE_BUTTON, 15);
    expect(onAnswered).toHaveBeenCalledWith({ kind: 'snoozed', minutes: 15 });
  });

  it('reports a failed save instead of an answer', async () => {
    firedReminders(stretch);
    respond.mockResolvedValueOnce(false);
    const shown = firstLivePrompt();
    const onAnswered = vi.fn();
    const onFailed = vi.fn();
    render(<ReminderPromptBody {...shown} onAnswered={onAnswered} onFailed={onFailed} />);

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(onAnswered).not.toHaveBeenCalled();
    expect(onFailed).toHaveBeenCalledWith('Could not update the reminder. Please try again.');
  });
});
