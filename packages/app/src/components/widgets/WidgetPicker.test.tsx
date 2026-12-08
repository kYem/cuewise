import { DEFAULT_SETTINGS } from '@cuewise/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSource } from '../../inbox/__fixtures__/inbox.fixtures';
import { offerInboxWidget } from '../../inbox/inbox-widget';
import { isCalendarFeatureEnabled } from '../../utils/google-calendar';
import {
  ALL_WIDGETS_OFF,
  ALL_WIDGETS_ON,
  everyWidget,
  everyWidgetButCalendar,
  mockWidgetPickerStores,
} from '../__fixtures__/widget-picker.fixtures';
import { WidgetPicker } from './WidgetPicker';
import { HOME_WIDGETS } from './widget-catalog';

vi.mock('../../stores/settings-store', () => ({ useSettingsStore: vi.fn() }));
vi.mock('../../stores/weather-store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../stores/weather-store')>()),
  useWeatherStore: vi.fn(),
}));
vi.mock('../../utils/google-calendar', () => ({ isCalendarFeatureEnabled: vi.fn() }));
vi.mock('../settings/WeatherLocationPicker', () => ({
  WeatherLocationPicker: () => <div data-testid="location-picker" />,
}));

// Every widget is on offer unless a test withholds one.
beforeEach(() => {
  offerInboxWidget([fakeSource([])]);
});

describe('WidgetPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isCalendarFeatureEnabled).mockReturnValue(true);
  });

  it('lists every widget with its destination', () => {
    mockWidgetPickerStores();
    render(<WidgetPicker />);

    for (const widget of HOME_WIDGETS) {
      expect(screen.getByRole('checkbox', { name: widget.label })).toBeInTheDocument();
    }
    const centered = HOME_WIDGETS.filter((w) => w.where(DEFAULT_SETTINGS) === 'Center');
    expect(screen.getAllByText('Center')).toHaveLength(centered.length);
  });

  it('drops the calendar on a build that could never render it', () => {
    vi.mocked(isCalendarFeatureEnabled).mockReturnValue(false);
    mockWidgetPickerStores();
    render(<WidgetPicker />);

    expect(screen.queryByRole('checkbox', { name: 'Calendar' })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Clock' })).toBeInTheDocument();
  });

  it('leaves the calendar out of a preset it cannot deliver', async () => {
    const user = userEvent.setup();
    vi.mocked(isCalendarFeatureEnabled).mockReturnValue(false);
    const { updateSettings } = mockWidgetPickerStores({ settings: ALL_WIDGETS_OFF });
    render(<WidgetPicker showPresets />);

    await user.click(screen.getByRole('button', { name: 'Everything' }));

    expect(updateSettings).toHaveBeenCalledWith(everyWidgetButCalendar(true));
  });

  it('writes only the toggled widget key', async () => {
    const user = userEvent.setup();
    const { updateSettings } = mockWidgetPickerStores({ settings: ALL_WIDGETS_OFF });
    render(<WidgetPicker />);

    await user.click(screen.getByRole('checkbox', { name: 'Clock' }));

    expect(updateSettings).toHaveBeenCalledTimes(1);
    expect(updateSettings).toHaveBeenCalledWith({ showClock: true });
  });

  it('drives the toggle from stored settings alone, never an optimistic local flip', async () => {
    const user = userEvent.setup();
    mockWidgetPickerStores({ settings: ALL_WIDGETS_OFF, saveSucceeds: false });
    render(<WidgetPicker />);

    await user.click(screen.getByRole('checkbox', { name: 'Clock' }));

    expect(screen.getByRole('checkbox', { name: 'Clock' })).not.toBeChecked();
  });

  it('drives preset results from stored settings alone, never an optimistic local flip', async () => {
    const user = userEvent.setup();
    mockWidgetPickerStores({ settings: ALL_WIDGETS_OFF, saveSucceeds: false });
    render(<WidgetPicker showPresets />);

    await user.click(screen.getByRole('button', { name: 'Everything' }));

    expect(screen.getByRole('checkbox', { name: 'Clock' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Notes' })).not.toBeChecked();
  });

  it('moves a widget to the other top corner', async () => {
    const user = userEvent.setup();
    const { updateSettings } = mockWidgetPickerStores({
      settings: { showInbox: true, inboxPosition: 'left' },
    });
    render(<WidgetPicker />);

    const inbox = screen.getByRole('group', { name: 'Inbox position' });
    await user.click(within(inbox).getByRole('button', { name: 'Right' }));

    expect(updateSettings).toHaveBeenCalledWith({ inboxPosition: 'right' });
  });

  it('turns a widget back off', async () => {
    const user = userEvent.setup();
    const { updateSettings } = mockWidgetPickerStores({ settings: { showNotes: true } });
    render(<WidgetPicker />);

    await user.click(screen.getByRole('checkbox', { name: 'Notes' }));

    expect(updateSettings).toHaveBeenCalledWith({ showNotes: false });
  });

  it('asks for a city when weather is on without one, since the widget would render nothing', () => {
    mockWidgetPickerStores({ settings: { showWeather: true }, hasWeatherLocation: false });
    render(<WidgetPicker />);

    expect(screen.getByText('Pick a city to see your weather.')).toBeInTheDocument();
  });

  it('holds the city prompt until the weather store has read storage', () => {
    mockWidgetPickerStores({
      settings: { showWeather: true },
      hasWeatherLocation: false,
      weatherInitialized: false,
    });
    render(<WidgetPicker />);

    expect(screen.queryByText('Pick a city to see your weather.')).not.toBeInTheDocument();
  });

  it('drops the city prompt once a location is set', () => {
    mockWidgetPickerStores({ settings: { showWeather: true }, hasWeatherLocation: true });
    render(<WidgetPicker />);

    expect(screen.queryByText('Pick a city to see your weather.')).not.toBeInTheDocument();
  });

  it('keeps the location control after a city is chosen, so the choice can be changed', () => {
    mockWidgetPickerStores({ settings: { showWeather: true }, hasWeatherLocation: true });
    render(<WidgetPicker />);

    expect(screen.getByTestId('location-picker')).toBeInTheDocument();
  });

  it('holds the location control until the weather store has read storage', () => {
    mockWidgetPickerStores({
      settings: { showWeather: true },
      hasWeatherLocation: false,
      weatherInitialized: false,
    });
    render(<WidgetPicker />);

    expect(screen.queryByTestId('location-picker')).not.toBeInTheDocument();
  });

  it('does not ask for a city while weather is off', () => {
    mockWidgetPickerStores({ settings: { showWeather: false }, hasWeatherLocation: false });
    render(<WidgetPicker />);

    expect(screen.queryByText('Pick a city to see your weather.')).not.toBeInTheDocument();
  });

  it('hides the location control while weather is off, even with a city already saved', () => {
    mockWidgetPickerStores({ settings: { showWeather: false }, hasWeatherLocation: true });
    render(<WidgetPicker />);

    expect(screen.queryByTestId('location-picker')).not.toBeInTheDocument();
  });

  it('hides presets by default, so a mistap cannot wipe a tuned home screen', () => {
    mockWidgetPickerStores();
    render(<WidgetPicker />);

    expect(screen.queryByRole('button', { name: 'Minimal' })).not.toBeInTheDocument();
  });

  it('writes the whole preset patch in one call', async () => {
    const user = userEvent.setup();
    const { updateSettings } = mockWidgetPickerStores({ settings: ALL_WIDGETS_ON });
    render(<WidgetPicker showPresets />);

    await user.click(screen.getByRole('button', { name: 'Minimal' }));

    expect(updateSettings).toHaveBeenCalledTimes(1);
    expect(updateSettings).toHaveBeenCalledWith(everyWidget(false));
  });

  it('leaves the toggles reflecting the preset it just applied', async () => {
    const user = userEvent.setup();
    mockWidgetPickerStores({ settings: ALL_WIDGETS_OFF });
    render(<WidgetPicker showPresets />);

    await user.click(screen.getByRole('button', { name: 'Everything' }));

    expect(screen.getByRole('checkbox', { name: 'Clock' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Calendar' })).toBeChecked();
  });

  it('marks the preset the home screen already matches', () => {
    mockWidgetPickerStores({ settings: ALL_WIDGETS_OFF });
    render(<WidgetPicker showPresets />);

    expect(screen.getByRole('button', { name: 'Minimal' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Everything' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('marks Recommended on a fresh profile, where applying it changes nothing visible', () => {
    mockWidgetPickerStores();
    render(<WidgetPicker showPresets />);

    expect(screen.getByRole('button', { name: 'Recommended' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('moves the mark to the preset just applied', async () => {
    const user = userEvent.setup();
    mockWidgetPickerStores({ settings: ALL_WIDGETS_OFF });
    render(<WidgetPicker showPresets />);

    await user.click(screen.getByRole('button', { name: 'Everything' }));

    expect(screen.getByRole('button', { name: 'Everything' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Minimal' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });
});
