import { configurePlatform } from '@cuewise/shared';
import { createSelectorMock, createSettingsStoreMock, reminderFactory } from '@cuewise/test-utils';
import { fakeNotifier } from '@cuewise/test-utils/mocks';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useReminderStore } from '../stores/reminder-store';
import { useSettingsStore } from '../stores/settings-store';
import { ReminderWidget } from './ReminderWidget';

vi.mock('../stores/reminder-store', () => ({
  useReminderStore: vi.fn(),
}));

vi.mock('../stores/settings-store', () => ({
  useSettingsStore: vi.fn(),
}));

const HOUR_MS = 60 * 60 * 1000;

// One active upcoming reminder plus the action fns the widget destructures.
function mockReminderStore(overrides: Record<string, unknown> = {}) {
  const upcoming = reminderFactory.build({
    id: 'upcoming-1',
    text: 'Review pull request',
    category: 'productivity',
    dueDate: new Date(Date.now() + 3 * HOUR_MS).toISOString(),
  });
  vi.mocked(useReminderStore).mockImplementation(
    createSelectorMock({
      upcomingReminders: [upcoming],
      overdueReminders: [],
      reminders: [upcoming],
      toggleReminder: vi.fn(),
      deleteReminder: vi.fn(),
      snoozeReminder: vi.fn(),
      setReminderPaused: vi.fn(),
      fireDueReminders: vi.fn(),
      initialize: vi.fn().mockResolvedValue(undefined),
      isLoading: false,
      error: null,
      habitHistory: [],
      ...overrides,
    })
  );
}

// The widget reads settings via selectors, so the mock must apply the selector.
function mockSettings(reminderPanelLayout: 'composed' | 'agenda', reminderPanelPinned = false) {
  vi.mocked(useSettingsStore).mockImplementation(
    createSettingsStoreMock({ reminderPanelLayout, reminderPanelPinned })
  );
}

function expandPanel() {
  fireEvent.click(screen.getByRole('button', { name: /Click to expand/ }));
}

describe('ReminderWidget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mounts the composed layout when reminderPanelLayout is "composed"', () => {
    mockReminderStore();
    mockSettings('composed');

    render(<ReminderWidget />);
    expandPanel();

    // The "N habits · N scheduled" sub-note is unique to the composed layout.
    expect(screen.getByText(/habits ·/)).toBeInTheDocument();
    expect(screen.queryByText('On schedule')).not.toBeInTheDocument();
  });

  it('mounts the agenda layout when reminderPanelLayout is "agenda"', () => {
    mockReminderStore();
    mockSettings('agenda');

    render(<ReminderWidget />);
    expandPanel();

    // The "On schedule" sub-note is unique to the agenda layout.
    expect(screen.getByText('On schedule')).toBeInTheDocument();
    expect(screen.queryByText(/habits ·/)).not.toBeInTheDocument();
  });

  it('renders the error fallback and no panel when the store reports an error', () => {
    mockReminderStore({ error: 'Failed to read storage' });
    mockSettings('composed');

    render(<ReminderWidget />);
    fireEvent.click(screen.getByRole('button', { name: /Click to see details/ }));

    expect(screen.getByText('Failed to load reminders')).toBeInTheDocument();
    expect(screen.queryByText('Scheduled')).not.toBeInTheDocument();
  });

  it('collapses on an outside click when not pinned', () => {
    mockReminderStore();
    mockSettings('composed', false);

    render(<ReminderWidget />);
    expandPanel();
    expect(screen.getByText(/habits ·/)).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByText(/habits ·/)).not.toBeInTheDocument();
  });

  it('stays open when a habit stats card is pressed', async () => {
    const habit = reminderFactory.build({
      id: 'habit-1',
      text: 'Drink water',
      category: 'health',
      dueDate: new Date(Date.now() + HOUR_MS).toISOString(),
      recurring: { frequency: 'interval', intervalMinutes: 30 },
    });
    mockReminderStore({ upcomingReminders: [habit], reminders: [habit] });
    mockSettings('composed', false);

    render(<ReminderWidget />);
    expandPanel();
    fireEvent.focus(screen.getByRole('button', { name: 'Mark Drink water done' }));
    fireEvent.mouseDown(await screen.findByRole('link', { name: 'View in Insights' }));

    expect(screen.getByText(/habits ·/)).toBeInTheDocument();
  });

  it('stays open on an outside click when pinned', () => {
    mockReminderStore();
    mockSettings('composed', true);

    render(<ReminderWidget />);
    // Auto-expand already opened the panel; no bell click needed.
    expect(screen.getByText(/habits ·/)).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(screen.getByText(/habits ·/)).toBeInTheDocument();
  });

  it('auto-expands the panel on mount when pinned', () => {
    mockReminderStore();
    mockSettings('composed', true);

    render(<ReminderWidget />);

    // No bell click — the panel is already open because the setting is pinned.
    expect(screen.getByText(/habits ·/)).toBeInTheDocument();
  });

  it('still collapses via the bell button when pinned', () => {
    mockReminderStore();
    mockSettings('composed', true);

    render(<ReminderWidget />);
    // Auto-expand opened it on mount; the bell must still toggle it closed.
    expect(screen.getByText(/habits ·/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Click to collapse/ }));
    expect(screen.queryByText(/habits ·/)).not.toBeInTheDocument();
  });

  it('keeps a manually collapsed pinned panel closed across a re-render', () => {
    mockReminderStore();
    mockSettings('composed', true);

    const { rerender } = render(<ReminderWidget />);
    fireEvent.click(screen.getByRole('button', { name: /Click to collapse/ }));
    expect(screen.queryByText(/habits ·/)).not.toBeInTheDocument();

    // A re-render with the same pinned value must not re-trip the auto-expand.
    rerender(<ReminderWidget />);
    expect(screen.queryByText(/habits ·/)).not.toBeInTheDocument();
  });

  it('re-arms click-away collapse after a live unpin', () => {
    mockReminderStore();
    mockSettings('composed', true);

    const { rerender } = render(<ReminderWidget />);
    expect(screen.getByText(/habits ·/)).toBeInTheDocument();

    // Unpinning at runtime must re-attach the outside-click listener.
    mockSettings('composed', false);
    rerender(<ReminderWidget />);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText(/habits ·/)).not.toBeInTheDocument();
  });

  it('persists the pinned setting when the header pin is clicked', () => {
    const updateSettings = vi.fn();
    mockReminderStore();
    vi.mocked(useSettingsStore).mockImplementation(
      createSettingsStoreMock({ reminderPanelLayout: 'composed', updateSettings })
    );

    render(<ReminderWidget />);
    expandPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Keep reminders open' }));

    expect(updateSettings).toHaveBeenCalledWith({ reminderPanelPinned: true });
  });

  describe('blocked-notifications hint', () => {
    const notifier = fakeNotifier();
    const BLOCKED = /Notifications are blocked for Cuewise/;

    beforeEach(() => {
      configurePlatform({ notifier });
      mockReminderStore();
      mockSettings('composed');
    });

    it('shows when the host has denied notifications', async () => {
      notifier.permission.mockResolvedValue('denied');

      render(<ReminderWidget />);
      expandPanel();

      expect(await screen.findByText(BLOCKED)).toBeInTheDocument();
    });

    it.each(['granted', 'unknown'] as const)(
      'stays hidden when permission is %s',
      async (state) => {
        notifier.permission.mockResolvedValue(state);

        render(<ReminderWidget />);
        expandPanel();

        await waitFor(() => expect(notifier.permission).toHaveBeenCalled());
        expect(screen.queryByText(BLOCKED)).not.toBeInTheDocument();
      }
    );

    it('re-checks on every open, so allowing them clears it', async () => {
      notifier.permission.mockResolvedValueOnce('denied').mockResolvedValue('granted');
      render(<ReminderWidget />);
      expandPanel();
      await screen.findByText(BLOCKED);

      fireEvent.click(screen.getByRole('button', { name: /Click to collapse/ }));
      expandPanel();

      await waitFor(() => expect(screen.queryByText(BLOCKED)).not.toBeInTheDocument());
    });
  });
});
