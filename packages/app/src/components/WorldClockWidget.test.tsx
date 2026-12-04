import { countryFromTimeZone, engineTimeZones } from '@cuewise/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
import * as Flags from 'country-flag-icons/react/1x1';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BROKEN_ZONE,
  HOME_ZONE,
  MONDAY_NOON_UTC,
  manyTokyoZones,
  mockWorldClockSettings,
  NEW_YORK_ZONE,
  TOKYO_ZONE,
  UTC_ZONE,
} from './__fixtures__/world-clock.fixtures';
import { WorldClockWidget } from './WorldClockWidget';

vi.mock('../stores/settings-store', () => ({ useSettingsStore: vi.fn() }));
vi.mock('@cuewise/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cuewise/shared')>()),
  deviceTimeZone: () => HOME_ZONE,
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(MONDAY_NOON_UTC);
});

afterEach(() => {
  vi.useRealTimers();
});

function openPopover() {
  fireEvent.click(screen.getByRole('button', { name: /world clock/i }));
  return screen.getByRole('dialog', { name: 'World clock' });
}

describe('WorldClockWidget', () => {
  it('renders nothing while the world clock is off', () => {
    mockWorldClockSettings({ showWorldClock: false });
    const { container } = render(<WorldClockWidget />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing without any cities', () => {
    mockWorldClockSettings({ worldClocks: [] });
    const { container } = render(<WorldClockWidget />);

    expect(container).toBeEmptyDOMElement();
  });

  it('gives way to the line under the big clock when the clock is on', () => {
    mockWorldClockSettings({ showClock: true });
    const { container } = render(<WorldClockWidget />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the first city's time on the chip", () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);

    const chip = screen.getByRole('button', { name: /world clock/i });
    expect(chip).toHaveTextContent('Tokyo');
    expect(chip).toHaveTextContent('21:00');
  });

  it('counts the other cities on the chip', () => {
    mockWorldClockSettings({ worldClocks: [TOKYO_ZONE, NEW_YORK_ZONE] });
    render(<WorldClockWidget />);

    expect(screen.getByRole('button', { name: /world clock/i })).toHaveTextContent('+1');
  });

  it('shows at most four cities from a longer synced list', () => {
    mockWorldClockSettings({ worldClocks: manyTokyoZones(6) });
    render(<WorldClockWidget />);

    expect(screen.getByRole('button', { name: /world clock/i })).toHaveTextContent('+3');
    expect(within(openPopover()).getAllByText('Tokyo')).toHaveLength(4);
  });

  it('follows the 12-hour setting', () => {
    mockWorldClockSettings({ timeFormat: '12h' });
    render(<WorldClockWidget />);

    expect(screen.getByRole('button', { name: /world clock/i })).toHaveTextContent('9:00 PM');
  });

  it('lists your own zone and each city with its difference from you', () => {
    mockWorldClockSettings({ worldClocks: [TOKYO_ZONE, NEW_YORK_ZONE] });
    render(<WorldClockWidget />);

    const dialog = openPopover();
    expect(within(dialog).getByText('London (you)')).toBeInTheDocument();
    expect(within(dialog).getByText('+8h')).toBeInTheDocument();
    expect(within(dialog).getByText('−5h')).toBeInTheDocument();
    expect(within(dialog).getByText('08:00')).toBeInTheDocument();
  });

  it('marks night and working hours on each row', () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);

    const tokyo = within(openPopover()).getByTestId(`world-clock-row-${TOKYO_ZONE.id}`);
    expect(within(tokyo).getByText('Night')).toBeInTheDocument();
    expect(within(tokyo).getByText('Off hours')).toBeInTheDocument();
  });

  it('shows a zone this browser cannot read as unavailable and keeps the rest', () => {
    mockWorldClockSettings({ worldClocks: [TOKYO_ZONE, BROKEN_ZONE] });
    render(<WorldClockWidget />);

    const dialog = openPopover();
    const broken = within(dialog).getByTestId(`world-clock-row-${BROKEN_ZONE.id}`);
    expect(within(broken).getByText('Unavailable')).toBeInTheDocument();
    expect(within(dialog).getByText('+8h')).toBeInTheDocument();
  });

  it("leads the chip with the first city's flag", () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);

    const chip = screen.getByRole('button', { name: /world clock/i });
    expect(chip.querySelector('[data-country="JP"]')).toBeInTheDocument();
  });

  it('keeps the globe on the chip for a zone without a country', () => {
    mockWorldClockSettings({ worldClocks: [UTC_ZONE] });
    render(<WorldClockWidget />);

    const chip = screen.getByRole('button', { name: /world clock/i });
    expect(chip.querySelector('[data-country]')).not.toBeInTheDocument();
    expect(chip.querySelector('.lucide-globe')).toBeInTheDocument();
  });

  it('leads each row with its flag and keeps day or night', () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);

    const dialog = openPopover();
    const home = within(dialog).getByTestId('world-clock-row-home');
    const tokyo = within(dialog).getByTestId(`world-clock-row-${TOKYO_ZONE.id}`);
    expect(home.querySelector('[data-country="GB"]')).toBeInTheDocument();
    expect(within(home).getByText('Day')).toBeInTheDocument();
    expect(tokyo.querySelector('[data-country="JP"]')).toBeInTheDocument();
    expect(within(tokyo).getByText('Night')).toBeInTheDocument();
  });

  it('keeps day or night on a row without a flag', () => {
    mockWorldClockSettings({ worldClocks: [UTC_ZONE] });
    render(<WorldClockWidget />);

    const utc = within(openPopover()).getByTestId(`world-clock-row-${UTC_ZONE.id}`);
    expect(utc.querySelector('[data-country]')).not.toBeInTheDocument();
    expect(within(utc).getByText('Day')).toBeInTheDocument();
  });

  it('has a flag for the country of every city zone in this engine', () => {
    const countries = new Set(engineTimeZones().flatMap((zone) => countryFromTimeZone(zone) ?? []));

    expect(countries.size).toBeGreaterThan(0);
    expect([...countries].filter((country) => !(country in Flags))).toEqual([]);
  });

  it('closes on Escape', () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);
    openPopover();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'World clock' })).not.toBeInTheDocument();
  });

  it('removes a city from the popover', () => {
    const updateSettings = vi.fn();
    mockWorldClockSettings({ worldClocks: [TOKYO_ZONE, NEW_YORK_ZONE] }, updateSettings);
    render(<WorldClockWidget />);
    const popover = openPopover();

    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));
    fireEvent.click(within(popover).getByRole('button', { name: 'Remove Tokyo' }));

    expect(updateSettings).toHaveBeenCalledWith({ worldClocks: [NEW_YORK_ZONE] });
  });

  it('edits every synced city, not only the four shown', () => {
    mockWorldClockSettings({ worldClocks: manyTokyoZones(6) });
    render(<WorldClockWidget />);
    const popover = openPopover();

    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));

    expect(within(popover).getAllByRole('button', { name: 'Remove Tokyo' })).toHaveLength(6);
  });

  it('goes back to the times when done editing', () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);
    const popover = openPopover();

    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));
    fireEvent.click(within(popover).getByRole('button', { name: 'Done' }));

    expect(within(popover).getByTestId('world-clock-row-tokyo')).toBeInTheDocument();
  });

  it('keeps the last city, so the editor does not vanish', () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);
    const popover = openPopover();

    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));

    expect(within(popover).getByRole('button', { name: 'Remove Tokyo' })).toBeDisabled();
  });

  it('stays open while editing', () => {
    mockWorldClockSettings({ worldClocks: [TOKYO_ZONE, NEW_YORK_ZONE] });
    render(<WorldClockWidget />);
    const popover = openPopover();

    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));
    fireEvent.mouseDown(within(popover).getByRole('button', { name: 'Remove Tokyo' }));

    expect(screen.getByRole('dialog', { name: 'World clock' })).toBeInTheDocument();
  });

  it('keeps Escape in an edited label from closing the popover', () => {
    mockWorldClockSettings();
    render(<WorldClockWidget />);
    const popover = openPopover();
    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));
    const label = within(popover).getByRole('textbox', { name: 'Label for Tokyo' });

    fireEvent.change(label, { target: { value: 'Office' } });
    fireEvent.keyDown(label, { key: 'Escape' });

    expect(screen.getByRole('dialog', { name: 'World clock' })).toBeInTheDocument();
    expect(label).toHaveValue('Tokyo');
  });

  it('saves a label draft when a click outside closes the popover', () => {
    const updateSettings = vi.fn();
    mockWorldClockSettings({}, updateSettings);
    render(<WorldClockWidget />);
    const popover = openPopover();
    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));
    const label = within(popover).getByRole('textbox', { name: 'Label for Tokyo' });
    label.focus();

    fireEvent.change(label, { target: { value: 'Office' } });
    fireEvent.mouseDown(document.body);

    expect(updateSettings).toHaveBeenCalledWith({
      worldClocks: [{ ...TOKYO_ZONE, label: 'Office' }],
    });
  });

  it('keeps the last city when two removals land before the save', () => {
    const updateSettings = vi.fn();
    mockWorldClockSettings({ worldClocks: [TOKYO_ZONE, NEW_YORK_ZONE] }, updateSettings);
    render(<WorldClockWidget />);
    const popover = openPopover();
    fireEvent.click(within(popover).getByRole('button', { name: 'Edit cities' }));

    fireEvent.click(within(popover).getByRole('button', { name: 'Remove Tokyo' }));
    fireEvent.click(within(popover).getByRole('button', { name: 'Remove NYC team' }));

    expect(updateSettings).toHaveBeenCalledTimes(1);
    expect(updateSettings).toHaveBeenCalledWith({ worldClocks: [NEW_YORK_ZONE] });
  });
});
