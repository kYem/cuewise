import { cn } from '@cuewise/ui';
import { Search } from 'lucide-react';
import type React from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isModalOpen } from '../utils/keyboard-shortcut';
import { KeyCaps } from './ShortcutCheatSheet';
import type { Shortcut, ShortcutId } from './shortcut-table';

export interface SettingsSearch {
  /** The labels of the settings sections a search matches. */
  find(query: string): readonly string[];
  open(query: string): void;
}

interface PaletteItem {
  id: string;
  label: string;
  accessibleName?: string;
  aside: React.ReactNode;
  run: () => void;
}

export function filterShortcuts(shortcuts: Shortcut[], query: string): Shortcut[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return shortcuts;
  }
  const byLabel = shortcuts.filter((s) => s.label.toLowerCase().includes(needle));
  const byKeyword = shortcuts.filter(
    (s) => !byLabel.includes(s) && s.keywords.some((keyword) => keyword.includes(needle))
  );
  return [...byLabel, ...byKeyword];
}

export const CommandPalette: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  shortcuts: Shortcut[];
  onRun: (id: ShortcutId) => void;
  settingsSearch?: SettingsSearch | null;
}> = ({ isOpen, onClose, shortcuts, onRun, settingsSearch }) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const needle = query.trim();
  const settingsLabel = needle === '' ? '' : (settingsSearch?.find(needle).join(', ') ?? '');
  const settingsItem: PaletteItem | null =
    settingsSearch && settingsLabel !== ''
      ? {
          id: 'settings-search',
          label: settingsLabel,
          accessibleName: `Search settings: ${settingsLabel}`,
          aside: <span className="text-xs text-tertiary">Settings</span>,
          run: () => settingsSearch.open(needle),
        }
      : null;
  const results: PaletteItem[] = [
    ...filterShortcuts(shortcuts, query).map((shortcut) => ({
      id: shortcut.id,
      label: shortcut.label,
      aside: <KeyCaps keys={shortcut.keys} />,
      run: () => onRun(shortcut.id),
    })),
    ...(settingsItem ? [settingsItem] : []),
  ];
  // The list can shrink under the selection while open, when a live action goes away.
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));
  const activeResult = results[activeIndex];
  const hasResults = results.length > 0;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const returnFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    // Here, not in `close`: the provider can also shut the palette (a second Cmd/Ctrl+K).
    return () => {
      setQuery('');
      setActive(0);
      // A command that opened a dialog keeps focus off the element now hidden behind it.
      if (!isModalOpen()) {
        returnFocus?.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const close = onClose;

  const choose = (item: PaletteItem | undefined) => {
    if (item === undefined) {
      return;
    }
    close();
    item.run();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length === 0) {
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + results.length) % results.length);
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(activeResult);
    }
  };

  // The search box is the only stop: Tab stays on it rather than reaching the page behind.
  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      inputRef.current?.focus();
    }
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[15vh] animate-fade-in">
      <button
        type="button"
        aria-label="Close command palette"
        tabIndex={-1}
        onClick={close}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm cursor-default"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={handleDialogKeyDown}
        className="relative w-full max-w-lg rounded-2xl bg-surface-elevated shadow-2xl border border-border overflow-hidden"
      >
        <div className="flex items-center gap-2 px-4 border-b border-border">
          <Search className="w-4 h-4 text-secondary" aria-hidden="true" />
          <input
            ref={inputRef}
            role="combobox"
            aria-label="Search commands"
            aria-expanded={hasResults}
            aria-controls={hasResults ? listId : undefined}
            aria-activedescendant={
              activeResult === undefined ? undefined : `${listId}-${activeResult.id}`
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search commands and settings"
            className="flex-1 py-3 bg-transparent text-primary placeholder:text-tertiary focus:outline-none"
          />
        </div>
        {!hasResults ? (
          <p className="px-4 py-6 text-sm text-secondary text-center">Nothing matches</p>
        ) : (
          <div
            id={listId}
            role="listbox"
            aria-label="Commands"
            className="max-h-80 overflow-y-auto py-1"
          >
            {results.map((item, index) => (
              <div
                key={item.id}
                id={`${listId}-${item.id}`}
                role="option"
                tabIndex={-1}
                aria-label={item.accessibleName}
                aria-selected={index === activeIndex}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(item)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    choose(item);
                  }
                }}
                className={cn(
                  'flex items-center justify-between gap-3 px-4 py-2 text-sm text-primary cursor-pointer',
                  index === activeIndex && 'bg-primary-100/60'
                )}
              >
                {item.label}
                {item.aside}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
