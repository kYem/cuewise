import { logger, type Settings } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { ArrowRight, Check, Search, X } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogChrome } from '../hooks/useDialogChrome';
import { useMoreBelow } from '../hooks/useMoreBelow';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { useSettingsStore } from '../stores/settings-store';
import { useSoundsStore } from '../stores/sounds-store';
import { featureRequestUrl } from '../utils/feedback-url';
import { SETTINGS_SECTIONS, type SettingsSection } from './settings/SettingsSections';
import { planSettingsSideEffects } from './settings/settings-apply';
import { settingsMatch } from './settings/settings-match';

function topDialog() {
  return Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')
  ).at(-1);
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Platform-specific sections injected by the host (e.g. the macOS "Posture" section). */
  extraSections?: SettingsSection[];
  /** The section to land on when the modal opens; unset keeps the last one visited. */
  initialSection?: string;
  returnFocusRef?: React.RefObject<HTMLDivElement | null>;
}

function SettingsSearch({
  value,
  onChange,
  inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className="flex items-center gap-2 rounded-[10px] border border-border bg-surface px-2.5 py-2 focus-within:ring-2 focus-within:ring-primary-300">
      <Search className="h-3.5 w-3.5 flex-none text-tertiary" />
      <input
        ref={inputRef}
        aria-label="Search settings"
        type="text"
        value={value}
        placeholder="Search settings…"
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-primary outline-none placeholder:text-tertiary"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          className="-my-1 flex h-6 w-6 flex-none items-center justify-center text-tertiary transition-colors hover:text-primary"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

const RENDERED_ROW = '[data-setting-row], button, a[href], input, select, textarea';

/** A section's search hit; it hides itself when every matching row is gated off and nothing rendered. */
function SearchResult({
  section,
  onJump,
  onEmptyChange,
  children,
}: {
  section: SettingsSection;
  onJump: () => void;
  onEmptyChange: (id: string, empty: boolean) => void;
  children: React.ReactNode;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(false);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) {
      return undefined;
    }
    const check = () => setEmpty(!body.querySelector(RENDERED_ROW));
    check();
    const observer = new MutationObserver(check);
    observer.observe(body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    onEmptyChange(section.id, empty);
  }, [section.id, empty, onEmptyChange]);

  return (
    <div hidden={empty} className="mb-5">
      <button
        type="button"
        onClick={onJump}
        className="mb-1 flex items-center gap-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary transition-colors hover:text-primary"
      >
        <section.icon className="h-3 w-3" />
        {section.label}
        <ArrowRight className="h-2.5 w-2.5 text-tertiary" />
      </button>
      <div ref={bodyRef}>{children}</div>
    </div>
  );
}

function SavedIndicator({ tick }: { tick: number }) {
  const [pulse, setPulse] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    setPulse(true);
    const timeout = setTimeout(() => setPulse(false), 1200);
    return () => clearTimeout(timeout);
  }, [tick]);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[11.5px] transition-colors',
        pulse ? 'text-success' : 'text-tertiary'
      )}
    >
      <Check className="h-3 w-3" />
      Changes save automatically
    </span>
  );
}

const SectionNavButton: React.FC<{
  section: SettingsSection;
  active: boolean;
  onSelect: () => void;
}> = ({ section, active, onSelect }) => (
  <button
    aria-current={active ? 'page' : undefined}
    type="button"
    onClick={onSelect}
    className={cn(
      'flex w-full flex-none items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400',
      active
        ? 'bg-surface-variant font-semibold text-primary'
        : 'text-secondary hover:bg-surface-variant hover:text-primary'
    )}
  >
    <section.icon className="h-[15px] w-[15px] flex-none" />
    {section.label}
  </button>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  extraSections,
  initialSection,
  returnFocusRef,
}) => {
  const { settings, updateSettings, resetToDefaults } = useSettingsStore();
  const reloadPomodoroSettings = usePomodoroStore((state) => state.reloadSettings);
  const openSoundsPanel = useSoundsStore((state) => state.openPanel);

  const [active, setActive] = useState<string>('timer');
  const [query, setQuery] = useState('');
  const [returnTo, setReturnTo] = useState<{ id: string; name: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navList = useMoreBelow();
  const focusHeading = useRef(false);
  const [savedTick, setSavedTick] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Instant-save: persist immediately, then run the sync-reload or pomodoro-reload side effects.
  const apply = useCallback(
    async (patch: Partial<Settings>) => {
      const prevSyncEnabled = settings.syncEnabled;
      const persisted = await updateSettings(patch);
      if (persisted) {
        setSavedTick((t) => t + 1);
      }

      const nextSyncEnabled = useSettingsStore.getState().settings.syncEnabled;
      const effects = planSettingsSideEffects(patch, prevSyncEnabled, nextSyncEnabled);
      if (effects.reload) {
        window.location.reload();
        return;
      }
      if (effects.reloadPomodoro) {
        await reloadPomodoroSettings();
      }
    },
    [settings.syncEnabled, updateSettings, reloadPomodoroSettings]
  );

  const set = useCallback(
    (patch: Partial<Settings>) => {
      apply(patch).catch((error: unknown) =>
        logger.error('Could not apply the settings change', error)
      );
    },
    [apply]
  );

  const handleReset = useCallback(async () => {
    const persisted = await resetToDefaults();
    await reloadPomodoroSettings();
    if (persisted) {
      setSavedTick((t) => t + 1);
    }
  }, [resetToDefaults, reloadPomodoroSettings]);

  const handleOpenSoundsPanel = useCallback(() => {
    openSoundsPanel();
    onClose();
  }, [openSoundsPanel, onClose]);

  useEffect(() => {
    if (isOpen) {
      setReturnTo(null);
    }
    if (isOpen && initialSection !== undefined) {
      setActive(initialSection);
      setQuery('');
    }
  }, [isOpen, initialSection]);

  const dialogRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // The host swaps this ref as its sticky header toggles; read it at close, not as an effect dep.
  const returnFocus = useRef(returnFocusRef);
  returnFocus.current = returnFocusRef;
  const [emptyResults, setEmptyResults] = useState<ReadonlySet<string>>(new Set());
  const handleEmptyChange = useCallback((id: string, empty: boolean) => {
    setEmptyResults((prev) => {
      if (prev.has(id) === empty) {
        return prev;
      }
      const next = new Set(prev);
      if (empty) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  useDialogChrome({ open: isOpen, onClose, ignoreEscape: () => topDialog() !== dialogRef.current });

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const opener = document.activeElement;
    searchRef.current?.focus();

    const containTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.defaultPrevented) {
        return;
      }
      const scope = topDialog();
      if (!scope) {
        return;
      }
      const stops = Array.from(
        scope.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, summary, [tabindex]'
        )
      ).filter(
        (el) =>
          el.tabIndex >= 0 &&
          !el.matches(':disabled, input[type="hidden"]') &&
          !el.closest('[hidden], [inert]') &&
          (el.checkVisibility?.() ?? true)
      );
      const first = stops.at(0);
      const last = stops.at(-1);
      const current = document.activeElement;
      if (!scope.contains(current) || (event.shiftKey ? current === first : current === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', containTab);
    return () => {
      document.removeEventListener('keydown', containTab);
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
        opener.focus();
      } else {
        returnFocus.current?.current
          ?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
          ?.focus();
      }
    };
  }, [isOpen]);

  // Reset scroll to top when switching section or entering/leaving search.
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
    // A jump to or from a row unmounts the button that had focus; land it on the new heading.
    if (focusHeading.current) {
      focusHeading.current = false;
      headingRef.current?.focus();
    }
  }, [active, query]);

  if (!isOpen) {
    return null;
  }

  const searching = query.trim().length > 0;
  const sections = extraSections?.length
    ? [...SETTINGS_SECTIONS, ...extraSections]
    : SETTINGS_SECTIONS;
  const allSections = [
    ...sections.filter((sec) => !sec.pinned),
    ...sections.filter((sec) => sec.pinned),
  ];
  // Results follow the nav, except a section named by the query leads.
  const named = (sec: SettingsSection) => settingsMatch(query, sec.label);
  const matched = allSections
    .filter(
      (sec) =>
        settingsMatch(query, sec.label, sec.terms) ||
        sec.rows?.some((row) => settingsMatch(query, row.label, row.help, row.keywords))
    )
    .sort((a, b) => Number(named(b)) - Number(named(a)));
  const activeSection = allSections.find((sec) => sec.id === active) ?? allSections[0];

  const accountSections = allSections.flatMap((sec) =>
    sec.accountServices?.length
      ? [{ id: sec.id, label: sec.label, services: sec.accountServices }]
      : []
  );

  const jumpToSection = (id: string, from?: SettingsSection, service?: string) => {
    if (!allSections.some((sec) => sec.id === id)) {
      return;
    }
    setQuery('');
    setActive(id);
    setReturnTo(
      from !== undefined && from.id !== id ? { id: from.id, name: service ?? from.label } : null
    );
    focusHeading.current = from !== undefined;
  };

  const returnToOrigin = (originId: string) => () => {
    setActive(originId);
    setReturnTo(null);
    focusHeading.current = true;
  };

  const renderSection = (sec: SettingsSection, filter: string) => {
    const Section = sec.component;
    const origin =
      !searching && sec.id === active && returnTo !== null
        ? { name: returnTo.name, back: returnToOrigin(returnTo.id) }
        : undefined;
    return (
      <Section
        s={settings}
        set={set}
        filter={filter}
        onReset={handleReset}
        onOpenSoundsPanel={handleOpenSoundsPanel}
        onOpenSection={(id, service) => jumpToSection(id, sec, service)}
        accountSections={accountSections}
        origin={origin}
      />
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 animate-fade-in">
      <button
        type="button"
        aria-label="Close settings"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-sm"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="relative flex h-[min(620px,88vh)] w-[min(880px,94vw)] flex-col overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-2xl backdrop-blur-xl animate-slide-up"
      >
        <header className="flex flex-none items-center gap-4 border-b border-divider px-5 py-4">
          <h2 className="mr-auto text-xl font-semibold text-primary">Settings</h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-primary transition-colors hover:bg-surface-variant"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[210px] flex-none flex-col gap-3 border-r border-divider p-3">
            <SettingsSearch inputRef={searchRef} value={query} onChange={setQuery} />
            <nav aria-label="Settings sections" className="flex min-h-0 flex-1 flex-col">
              <div
                ref={navList.listRef}
                onScroll={navList.measure}
                className={cn(
                  '-mx-1 min-h-0 flex-1 overflow-y-auto px-1',
                  navList.moreBelow &&
                    '[mask-image:linear-gradient(to_bottom,#000_calc(100%-2.5rem),transparent)]'
                )}
              >
                <div ref={navList.contentRef} className="flex flex-col gap-0.5">
                  {allSections
                    .filter((sec) => !sec.pinned)
                    .map((sec) => (
                      <SectionNavButton
                        key={sec.id}
                        section={sec}
                        active={!searching && active === sec.id}
                        onSelect={() => jumpToSection(sec.id)}
                      />
                    ))}
                </div>
              </div>
              {allSections.some((sec) => sec.pinned) && (
                <div className="mt-2 flex flex-none flex-col gap-0.5 border-t border-divider pt-2">
                  {allSections
                    .filter((sec) => sec.pinned)
                    .map((sec) => (
                      <SectionNavButton
                        key={sec.id}
                        section={sec}
                        active={!searching && active === sec.id}
                        onSelect={() => jumpToSection(sec.id)}
                      />
                    ))}
                </div>
              )}
            </nav>
          </aside>

          <div ref={bodyRef} className="flex-1 overflow-y-auto px-6 py-5">
            {searching ? (
              <>
                {matched.every((sec) => emptyResults.has(sec.id)) && (
                  <div className="flex flex-col items-center gap-3 py-16 text-center text-sm text-tertiary">
                    <Search className="h-6 w-6 opacity-60" />
                    <p>No settings match “{query.trim()}”</p>
                  </div>
                )}
                {matched.map((sec) => (
                  <SearchResult
                    key={sec.id}
                    section={sec}
                    onJump={() => jumpToSection(sec.id)}
                    onEmptyChange={handleEmptyChange}
                  >
                    {renderSection(
                      sec,
                      query.trim().toLowerCase() === sec.label.toLowerCase() ? '' : query
                    )}
                  </SearchResult>
                ))}
              </>
            ) : (
              <>
                <h3
                  ref={headingRef}
                  tabIndex={-1}
                  className="mb-2 text-base font-semibold text-primary focus:outline-none"
                >
                  {activeSection.label}
                </h3>
                {renderSection(activeSection, '')}
              </>
            )}
          </div>
        </div>

        <footer className="flex flex-none items-center justify-between border-t border-divider px-5 py-2.5">
          <div className="flex items-center gap-3 text-[11.5px] text-tertiary">
            <span>
              {__APP_NAME__}{' '}
              <a
                href="https://github.com/kYem/cuewise/blob/main/apps/browser-extension/CHANGELOG.md"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary transition-colors hover:underline"
              >
                v{__APP_VERSION__}
              </a>
            </span>
            <a
              href={featureRequestUrl({ source: 'settings' })}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary transition-colors hover:underline"
            >
              Request a feature
            </a>
          </div>
          {(searching || !activeSection.manualSave) && <SavedIndicator tick={savedTick} />}
        </footer>
      </div>
    </div>,
    document.body
  );
};
