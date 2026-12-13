import { fireEvent, type RenderResult, render, screen } from '@testing-library/react';
import type React from 'react';
import { type Mock, vi } from 'vitest';
import type { SettingsSearch } from '../CommandPalette';
import {
  ShortcutProvider,
  useSettingsSearch,
  useShortcutAction,
  useShortcutUi,
} from '../ShortcutProvider';
import type { ShortcutId } from '../shortcut-table';

const keyListeners: Array<(event: KeyboardEvent) => void> = [];

export function press(key: string, init: KeyboardEventInit = {}, target: Element = document.body) {
  return fireEvent.keyDown(target, { key, ...init });
}

export function paletteSearch(): HTMLElement {
  return screen.getByRole('combobox', { name: 'Search commands' });
}

/** `navigator.platform` for the palette chord; restore with `vi.restoreAllMocks()`. */
export function onPlatform(platform: 'MacIntel' | 'Win32'): void {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
}

/** A stand-in page listener: a spy called for each keydown the predicate accepts. */
export function listenFor(predicate: (event: KeyboardEvent) => boolean): Mock {
  const spy = vi.fn();
  const listener = (event: KeyboardEvent) => {
    if (predicate(event)) {
      spy();
    }
  };
  document.addEventListener('keydown', listener);
  keyListeners.push(listener);
  return spy;
}

export function removeKeyListeners(): void {
  for (const listener of keyListeners.splice(0)) {
    document.removeEventListener('keydown', listener);
  }
}

/** `rerender` keeps the provider, so a test re-renders with just its own tree. */
export function renderWithShortcuts(ui: React.ReactElement): RenderResult {
  const result = render(<ShortcutProvider>{ui}</ShortcutProvider>);
  return {
    ...result,
    rerender: (next: React.ReactNode) => {
      result.rerender(<ShortcutProvider>{next}</ShortcutProvider>);
    },
  };
}

export const RegisterAction: React.FC<{ id: ShortcutId; run: (() => void) | null }> = ({
  id,
  run,
}) => {
  useShortcutAction(id, run);
  return null;
};

export const RegisterSettingsSearch: React.FC<{ search: SettingsSearch }> = ({ search }) => {
  useSettingsSearch(search);
  return null;
};

/** A settings search that always matches the one `label`. */
export function settingsSearchFor(label: string): SettingsSearch {
  return { find: () => [label], open: vi.fn() };
}

/** Renders `ui` next to `LiveIds`, for asserting which actions are on offer. */
export function renderWithLiveIds(ui: React.ReactElement): RenderResult {
  return renderWithShortcuts(
    <>
      {ui}
      <LiveIds />
    </>
  );
}

export function liveIds(): HTMLElement {
  return screen.getByTestId('live');
}

/** The ids the cheat sheet and palette would list right now, space-separated. */
export const LiveIds: React.FC = () => {
  const ui = useShortcutUi();
  return <p data-testid="live">{ui?.liveShortcuts.map((s) => s.id).join(' ')}</p>;
};

export const RunButton: React.FC<{ id: ShortcutId }> = ({ id }) => {
  const ui = useShortcutUi();
  return <button type="button" aria-label={`run ${id}`} onClick={() => ui?.run(id)} />;
};
