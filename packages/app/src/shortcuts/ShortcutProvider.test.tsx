import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  LiveIds,
  onPlatform,
  paletteSearch,
  press,
  RegisterAction,
  RegisterSettingsSearch,
  RunButton,
  renderWithShortcuts,
  settingsSearchFor,
} from './__fixtures__/shortcuts.fixtures';

describe('ShortcutProvider registry', () => {
  it('lists an action only while a component has registered it', () => {
    const { rerender } = renderWithShortcuts(
      <>
        <RegisterAction id="settings" run={vi.fn()} />
        <LiveIds />
      </>
    );
    expect(screen.getByTestId('live')).toHaveTextContent('settings');

    rerender(<LiveIds />);
    expect(screen.getByTestId('live')).not.toHaveTextContent('settings');
  });

  it('treats a null handler as not live', () => {
    renderWithShortcuts(
      <>
        <RegisterAction id="goal.add" run={null} />
        <LiveIds />
      </>
    );

    expect(screen.getByTestId('live')).not.toHaveTextContent('goal.add');
  });

  it('runs the latest handler a component passed', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderWithShortcuts(
      <>
        <RegisterAction id="settings" run={first} />
        <RunButton id="settings" />
      </>
    );
    rerender(
      <>
        <RegisterAction id="settings" run={second} />
        <RunButton id="settings" />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: 'run settings' }));

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it('keeps the newer handler when an older one unmounts after it', () => {
    const older = vi.fn();
    const newer = vi.fn();
    const { rerender } = renderWithShortcuts(
      <>
        <RegisterAction id="settings" run={older} />
        <RegisterAction key="newer" id="settings" run={newer} />
        <LiveIds />
        <RunButton id="settings" />
      </>
    );
    rerender(
      <>
        <RegisterAction key="newer" id="settings" run={newer} />
        <LiveIds />
        <RunButton id="settings" />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: 'run settings' }));

    expect(screen.getByTestId('live')).toHaveTextContent('settings');
    expect(newer).toHaveBeenCalledOnce();
    expect(older).not.toHaveBeenCalled();
  });

  it('always offers navigation and help', () => {
    renderWithShortcuts(<LiveIds />);

    expect(screen.getByTestId('live')).toHaveTextContent('go.pomodoro');
    expect(screen.getByTestId('live')).toHaveTextContent('help');
  });

  it('navigates by hash', () => {
    window.location.hash = '';
    renderWithShortcuts(<RunButton id="go.insights" />);

    fireEvent.click(screen.getByRole('button', { name: 'run go.insights' }));

    expect(window.location.hash).toBe('#insights');
  });

  it('offers and runs nothing outside the provider', () => {
    const run = vi.fn();
    render(
      <>
        <RegisterAction id="settings" run={run} />
        <LiveIds />
      </>
    );

    fireEvent.keyDown(document.body, { key: 's' });

    expect(screen.getByTestId('live')).toBeEmptyDOMElement();
    expect(run).not.toHaveBeenCalled();
  });
});

describe('ShortcutProvider settings search', () => {
  function searchPalette(query: string) {
    press('k', { ctrlKey: true });
    fireEvent.change(paletteSearch(), { target: { value: query } });
  }

  it('offers the registered settings search in the palette', () => {
    onPlatform('Win32');
    renderWithShortcuts(<RegisterSettingsSearch search={settingsSearchFor('Timer')} />);

    searchPalette('break');

    expect(screen.getByRole('option', { name: 'Search settings: Timer' })).toBeInTheDocument();
  });

  it('drops the settings search once its registrant unmounts', () => {
    onPlatform('Win32');
    const { rerender } = renderWithShortcuts(
      <RegisterSettingsSearch search={settingsSearchFor('Timer')} />
    );
    rerender(null);

    searchPalette('break');

    expect(screen.queryByRole('option', { name: /^Search settings/ })).not.toBeInTheDocument();
  });

  it('keeps the newer settings search when an older one unmounts after it', () => {
    onPlatform('Win32');
    const newer = settingsSearchFor('Background');
    const { rerender } = renderWithShortcuts(
      <>
        <RegisterSettingsSearch key="older" search={settingsSearchFor('Timer')} />
        <RegisterSettingsSearch key="newer" search={newer} />
      </>
    );
    rerender(
      <>
        <RegisterSettingsSearch key="newer" search={newer} />
      </>
    );

    searchPalette('break');

    expect(screen.getByRole('option', { name: 'Search settings: Background' })).toBeInTheDocument();
  });
});
