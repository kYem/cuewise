import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockWidgetPickerStores } from './__fixtures__/widget-picker.fixtures';
import { WelcomeModal } from './WelcomeModal';

vi.mock('../stores/settings-store', () => ({ useSettingsStore: vi.fn() }));
vi.mock('../stores/weather-store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../stores/weather-store')>()),
  useWeatherStore: vi.fn(),
}));
vi.mock('../utils/google-calendar', () => ({ isCalendarFeatureEnabled: vi.fn(() => true) }));
// A real input, not a placeholder div: the document-level Escape handler has to coexist with a
// text field in the modal.
vi.mock('./settings/WeatherLocationPicker', () => ({
  WeatherLocationPicker: () => (
    <input type="text" aria-label="City" data-testid="location-picker" />
  ),
}));

describe('WelcomeModal', () => {
  it('should render when isOpen is true', () => {
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('Welcome to Cuewise!')).toBeInTheDocument();
    expect(screen.getByText('Your personal productivity companion')).toBeInTheDocument();
  });

  it('declares itself a modal dialog, which is what silences page shortcuts behind it', () => {
    // isShortcutKeyEvent looks for [role="dialog"][aria-modal="true"], so without these the C
    // shortcut swaps the quote slot on the page a first-run user cannot see.
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
  });

  it('should not render when isOpen is false', () => {
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={false} onClose={vi.fn()} />);

    expect(screen.queryByText('Welcome to Cuewise!')).not.toBeInTheDocument();
  });

  it('closes when Done is clicked', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should call onClose when backdrop is clicked', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockWidgetPickerStores();

    render(<WelcomeModal isOpen={true} onClose={onClose} />);

    const backdrop = screen.getByLabelText('Close welcome modal');
    await user.click(backdrop);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should call onClose when Escape key is pressed', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockWidgetPickerStores();

    render(<WelcomeModal isOpen={true} onClose={onClose} />);

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('survives Escape pressed inside the city field, which onboarding cannot be reopened after', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockWidgetPickerStores({ settings: { showWeather: true }, hasWeatherLocation: false });

    render(<WelcomeModal isOpen={true} onClose={onClose} />);
    await user.click(screen.getByRole('textbox', { name: 'City' }));
    await user.keyboard('{Escape}');

    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows the widget picker with presets', () => {
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Clock' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recommended' })).toBeInTheDocument();
  });

  it('keeps Done outside the scrolling region, so growth cannot push it out of reach', () => {
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('flex', 'flex-col', 'max-h-[90vh]', 'overflow-hidden');

    const [body] = Array.from(dialog.querySelectorAll<HTMLElement>('.overflow-y-auto'));
    expect(body).toHaveClass('min-h-0', 'flex-1');
    expect(body).toContainElement(screen.getByRole('checkbox', { name: 'Clock' }));

    const done = screen.getByRole('button', { name: 'Done' });
    expect(body).not.toContainElement(done);
    expect(done.parentElement).toHaveClass('flex-shrink-0');
  });

  it('offers sign-in under Done', async () => {
    const user = userEvent.setup();
    const onSignIn = vi.fn();
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={vi.fn()} onSignIn={onSignIn} />);

    await user.click(screen.getByRole('button', { name: 'Sign in to sync' }));

    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('closes the welcome when sign-in is chosen', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={onClose} onSignIn={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Sign in to sync' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers no sign-in when there is nothing to sign in to', () => {
    mockWidgetPickerStores();
    render(<WelcomeModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Sign in to sync' })).not.toBeInTheDocument();
  });
});
