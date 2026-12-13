import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SETTINGS_SECTIONS, searchSections } from '../components/settings/SettingsSections';
import { CommandPalette, filterShortcuts } from './CommandPalette';
import { SHORTCUTS } from './shortcut-table';

const ALL = [...SHORTCUTS];

function renderPalette({ withSettings = false } = {}) {
  const onRun = vi.fn();
  const onClose = vi.fn();
  const openSettings = vi.fn();
  const settingsSearch = withSettings
    ? {
        find: (query: string) =>
          searchSections(SETTINGS_SECTIONS, query).map((section) => section.label),
        open: openSettings,
      }
    : null;
  render(
    <CommandPalette
      isOpen
      onClose={onClose}
      shortcuts={ALL}
      onRun={onRun}
      settingsSearch={settingsSearch}
    />
  );
  return {
    onRun,
    onClose,
    openSettings,
    input: screen.getByRole('combobox', { name: 'Search commands' }),
  };
}

describe('filterShortcuts', () => {
  it('puts label matches before keyword matches', () => {
    expect(filterShortcuts(ALL, 'focus').map((s) => s.id)).toEqual(['focus', 'go.pomodoro']);
  });

  it('finds a command by keyword alone', () => {
    expect(filterShortcuts(ALL, 'prefs').map((s) => s.id)).toEqual(['settings']);
  });

  it('ignores case', () => {
    expect(filterShortcuts(ALL, 'FOCUS').map((s) => s.id)).toEqual(['focus', 'go.pomodoro']);
  });

  it('lists everything for a blank query', () => {
    expect(filterShortcuts(ALL, '  ')).toHaveLength(ALL.length);
  });
});

describe('CommandPalette', () => {
  it('focuses the search when it opens', () => {
    const { input } = renderPalette();

    expect(input).toHaveFocus();
  });

  it('runs the top match on Enter and closes', () => {
    const { onRun, onClose, input } = renderPalette();

    fireEvent.change(input, { target: { value: 'prefs' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onClose).toHaveBeenCalled();
    expect(onRun).toHaveBeenCalledWith('settings');
  });

  it('moves the selection with the arrow keys', () => {
    const { onRun, input } = renderPalette();

    fireEvent.change(input, { target: { value: 'focus' } });
    fireEvent.keyDown(input, { key: 'ArrowDown' });

    expect(screen.getByRole('option', { name: /Pomodoro/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRun).toHaveBeenCalledWith('go.pomodoro');
  });

  it('wraps from the top to the bottom', () => {
    const { input } = renderPalette();

    fireEvent.change(input, { target: { value: 'focus' } });
    fireEvent.keyDown(input, { key: 'ArrowUp' });

    expect(screen.getByRole('option', { name: /Pomodoro/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('runs a command when clicked', () => {
    const { onRun } = renderPalette();

    fireEvent.click(screen.getByRole('option', { name: /Insights/ }));

    expect(onRun).toHaveBeenCalledWith('go.insights');
  });

  it('says so when nothing matches', () => {
    const { input } = renderPalette();

    fireEvent.change(input, { target: { value: 'zzz' } });

    expect(screen.getByText('Nothing matches')).toBeInTheDocument();
  });

  it('stops claiming a list once nothing matches', () => {
    const { input } = renderPalette();

    fireEvent.change(input, { target: { value: 'zzz' } });

    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-controls');
  });

  it('does nothing on Enter or the arrows when nothing matches', () => {
    const { onRun, input } = renderPalette();

    fireEvent.change(input, { target: { value: 'zzz' } });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onRun).not.toHaveBeenCalled();
  });

  it('keeps a selection when the list shrinks under it', () => {
    const onRun = vi.fn();
    const { rerender } = render(
      <CommandPalette isOpen onClose={vi.fn()} shortcuts={ALL} onRun={onRun} />
    );
    const input = screen.getByRole('combobox', { name: 'Search commands' });
    for (let i = 0; i < 5; i++) {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
    }

    rerender(<CommandPalette isOpen onClose={vi.fn()} shortcuts={ALL.slice(0, 2)} onRun={onRun} />);
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onRun).toHaveBeenCalledWith(ALL[1]?.id);
  });

  it('keeps Tab inside the palette', () => {
    const { input } = renderPalette();

    const allowed = fireEvent.keyDown(input, { key: 'Tab' });

    expect(allowed).toBe(false);
  });

  it('closes on Escape wherever focus sits inside it', () => {
    const { onClose } = renderPalette();

    fireEvent.keyDown(screen.getByRole('option', { name: /Insights/ }), { key: 'Escape' });

    expect(onClose).toHaveBeenCalled();
  });

  it('closes when the backdrop is clicked', () => {
    const { onClose } = renderPalette();

    fireEvent.click(screen.getByRole('button', { name: 'Close command palette' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('offers a settings search naming the section it matches', () => {
    const { input } = renderPalette({ withSettings: true });

    fireEvent.change(input, { target: { value: 'short break' } });

    expect(screen.getByRole('option', { name: 'Search settings: Timer' })).toBeInTheDocument();
  });

  it('offers a single settings search however many sections match', () => {
    const { input } = renderPalette({ withSettings: true });

    fireEvent.change(input, { target: { value: 'break' } });

    expect(screen.getAllByRole('option', { name: /^Search settings:/ })).toEqual([
      screen.getByRole('option', { name: 'Search settings: Timer, Sound & music, Home screen' }),
    ]);
  });

  it('opens Settings on the typed search when a section is chosen', () => {
    const { openSettings, input } = renderPalette({ withSettings: true });

    fireEvent.change(input, { target: { value: ' short break ' } });
    fireEvent.click(screen.getByRole('option', { name: 'Search settings: Timer' }));

    expect(openSettings).toHaveBeenCalledWith('short break');
  });

  it('lists only commands for a blank search', () => {
    renderPalette({ withSettings: true });

    expect(screen.queryByRole('option', { name: /^Search settings/ })).not.toBeInTheDocument();
  });

  it('closes on Escape', () => {
    const { onClose, input } = renderPalette();

    fireEvent.keyDown(input, { key: 'Escape' });

    expect(onClose).toHaveBeenCalled();
  });
});
