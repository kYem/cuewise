import {
  formatClockTime,
  formatLongDate,
  getDueConceptCards,
  getGreeting,
  logger,
} from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import {
  BarChart3,
  BookMarked,
  Brain,
  Flag,
  Keyboard,
  PanelRight,
  Settings,
  Timer,
} from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useClickOutside } from '../hooks/useClickOutside';
import { useConceptNudge } from '../hooks/useConceptNudge';
import { useReviewPrompt } from '../hooks/useReviewPrompt';
import { useWhatsNew } from '../hooks/useWhatsNew';
import type { NotionHost } from '../notion/notion-host';
import { useSettingsSearch, useShortcutAction, useShortcutUi } from '../shortcuts/ShortcutProvider';
import { useConceptCardsStore } from '../stores/concept-cards-store';
import { useFocusModeStore } from '../stores/focus-mode-store';
import { useGoalStore } from '../stores/goal-store';
import { usePomodoroStorageSync, usePomodoroStore } from '../stores/pomodoro-store';
import { useQuoteStore } from '../stores/quote-store';
import { useSettingsStore } from '../stores/settings-store';
import { useSyncController } from '../sync/sync-controller';
import { preloadImages } from '../utils/image-preload-cache';
import { ActivePomodoroWidget } from './ActivePomodoroWidget';
import { Clock } from './Clock';
import { ConceptDueBadge } from './ConceptDueBadge';
import { ConceptForm } from './ConceptForm';
import { ConceptNudge } from './ConceptNudge';
import { ConceptRotation } from './ConceptRotation';
import { GoalsSection } from './GoalsSection';
import { GoalButton } from './goals';
import { InboxWidget } from './InboxWidget';
import { Modal } from './Modal';
import { NotesWidget } from './NotesWidget';
import { QuickLinksWidget } from './QuickLinksWidget';
import { QuoteDisplay } from './QuoteDisplay';
import { ReminderWidget } from './ReminderWidget';
import { ReviewPromptModal } from './ReviewPromptModal';
import { SettingsModal } from './SettingsModal';
import { SyncMenuFooter } from './SyncMenuFooter';
import { INBOX_SECTION_ID } from './settings/InboxSettingsSection';
import { INTEGRATIONS_SECTION_ID } from './settings/NotionSettingsSection';
import {
  allSettingsSections,
  type SettingsSection,
  searchSections,
} from './settings/SettingsSections';
import { CLOUD_SYNC_SECTION_ID } from './settings/SyncSettingsSection';
import { WeatherWidget } from './WeatherWidget';
import { WelcomeModal } from './WelcomeModal';
import { WhatsNewNotice } from './WhatsNewNotice';
import { WorldClockWidget } from './WorldClockWidget';
import { AddWidgetChip } from './widgets/AddWidgetChip';
import { offeredHomeWidgets } from './widgets/widget-catalog';

type SettingsOpening =
  | { section?: string; query?: undefined }
  | { section?: undefined; query: string };

interface NewTabPageProps {
  /** Platform-specific settings sections injected by the host (macOS Posture). */
  extraSections?: SettingsSection[];
  notionHost?: NotionHost;
}

export const NewTabPage: React.FC<NewTabPageProps> = ({ extraSections, notionHost }) => {
  const initializeQuotes = useQuoteStore((state) => state.initialize);
  const refreshQuote = useQuoteStore((state) => state.refreshQuote);
  const initializeSettings = useSettingsStore((state) => state.initialize);
  const settingsLoading = useSettingsStore((state) => state.isLoading);
  const quoteChangeInterval = useSettingsStore((state) => state.settings.quoteChangeInterval);
  const showThemeSwitcher = useSettingsStore((state) => state.settings.showThemeSwitcher);
  const showClock = useSettingsStore((state) => state.settings.showClock);
  const showQuickLinks = useSettingsStore((state) => state.settings.showQuickLinks);
  const showNotes = useSettingsStore((state) => state.settings.showNotes);
  const showInbox = useSettingsStore((state) => state.settings.showInbox);
  const quickLinksPosition = useSettingsStore((state) => state.settings.quickLinksPosition);
  const notesPosition = useSettingsStore((state) => state.settings.notesPosition);
  const inboxPosition = useSettingsStore((state) => state.settings.inboxPosition);
  const inboxOffered = useMemo(
    () => offeredHomeWidgets().some((widget) => widget.key === 'showInbox'),
    []
  );
  const weatherPosition = useSettingsStore((state) => state.settings.weatherPosition);
  const worldClockPosition = useSettingsStore((state) => state.settings.worldClockPosition);
  const conceptCardsEnabled = useSettingsStore((state) => state.settings.conceptCardsEnabled);
  const conceptNudgeDismissed = useSettingsStore((state) => state.settings.conceptNudgeDismissed);
  const conceptNudgeCount = useSettingsStore((state) => state.settings.conceptNudgeCount);
  const conceptNudgeLastShownAt = useSettingsStore(
    (state) => state.settings.conceptNudgeLastShownAt
  );
  const quotes = useQuoteStore((state) => state.quotes);
  const conceptCards = useConceptCardsStore((state) => state.cards);
  const conceptsLoading = useConceptCardsStore((state) => state.isLoading);
  const initializeConcepts = useConceptCardsStore((state) => state.initialize);
  const conceptDueCount = useMemo(
    () => (conceptCardsEnabled ? getDueConceptCards(conceptCards, new Date()).length : 0),
    [conceptCardsEnabled, conceptCards]
  );
  const timeFormat = useSettingsStore((state) => state.settings.timeFormat);
  const focusModeImageCategory = useSettingsStore((state) => state.settings.focusModeImageCategory);
  const quoteDisplayMode = useSettingsStore((state) => state.settings.quoteDisplayMode);
  const focusPosition = useSettingsStore((state) => state.settings.focusPosition);
  const hasSeenOnboarding = useSettingsStore((state) => state.settings.hasSeenOnboarding);
  const reviewPromptDismissed = useSettingsStore((state) => state.settings.reviewPromptDismissed);
  const reviewPromptCount = useSettingsStore((state) => state.settings.reviewPromptCount);
  const reviewPromptLastShownAt = useSettingsStore(
    (state) => state.settings.reviewPromptLastShownAt
  );
  const whatsNewSeenVersion = useSettingsStore((state) => state.settings.whatsNewSeenVersion);
  const whatsNewFirstShown = useSettingsStore((state) => state.settings.whatsNewFirstShown);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const initializePomodoro = usePomodoroStore((state) => state.initialize);
  const pomodoroStatus = usePomodoroStore((state) => state.status);
  const pomodoroSessions = usePomodoroStore((state) => state.sessions);
  const goals = useGoalStore((state) => state.goals);

  // Enable cross-tab synchronization for Pomodoro timer
  usePomodoroStorageSync();

  const shortcutUi = useShortcutUi();
  const syncController = useSyncController();
  const [settingsOpening, setSettingsOpening] = useState<SettingsOpening | null>(null);
  const settingsSearch = useMemo(() => {
    const sections = allSettingsSections(extraSections);
    return {
      find: (query: string) => searchSections(sections, query).map((sec) => sec.label),
      open: (query: string) => setSettingsOpening({ query }),
    };
  }, [extraSections]);
  useSettingsSearch(settingsSearch);
  const [isAddConceptOpen, setIsAddConceptOpen] = useState(false);
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(false);

  // #settings[/<section>] deep link (the macOS tray, the toolbar popup): open the modal, then clear
  // the hash silently so refresh/back land on plain home.
  useEffect(() => {
    const openFromHash = () => {
      const link = /^#settings(?:\/([\w-]+))?$/.exec(window.location.hash);
      if (link) {
        setSettingsOpening({ section: link[1] });
        window.history.replaceState(null, '', window.location.pathname);
      }
    };
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    return () => {
      window.removeEventListener('hashchange', openFromHash);
    };
  }, []);

  const whatsNew = useWhatsNew({
    ready: !settingsLoading,
    hasSeenOnboarding,
    seenVersion: whatsNewSeenVersion,
    firstShown: whatsNewFirstShown,
    updateSettings,
  });
  const reviewPrompt = useReviewPrompt({
    ready: !settingsLoading,
    pomodoroIdle: pomodoroStatus === 'idle',
    hasSeenOnboarding,
    goals,
    sessions: pomodoroSessions,
    dismissed: reviewPromptDismissed,
    count: reviewPromptCount,
    lastShownAt: reviewPromptLastShownAt,
    updateSettings,
  });
  const totalQuoteViews = useMemo(
    () => quotes.reduce((sum, quote) => sum + (quote.viewCount ?? 0), 0),
    [quotes]
  );
  const conceptNudge = useConceptNudge({
    ready: !settingsLoading && !conceptsLoading,
    enabled: conceptCardsEnabled,
    conceptCount: conceptCards.length,
    totalQuoteViews,
    dismissed: conceptNudgeDismissed,
    count: conceptNudgeCount,
    lastShownAt: conceptNudgeLastShownAt,
    updateSettings,
  });
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [lastManualRefresh, setLastManualRefresh] = useState(Date.now());
  const [currentTime, setCurrentTime] = useState(new Date());
  const [showStickyHeader, setShowStickyHeader] = useState(false);
  const stickyMenuRef = useRef<HTMLDivElement>(null);
  const floatingMenuRef = useRef<HTMLDivElement>(null);
  const headerSentinelRef = useRef<HTMLDivElement>(null);
  const pomodoroImagePreloaded = useRef(false);

  // Update time every second for sticky header
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Observe sentinel element visibility to show/hide sticky header
  useEffect(() => {
    const sentinelRef = headerSentinelRef.current;

    const observer = new IntersectionObserver(
      ([entry]) => {
        // Show sticky header when sentinel is not visible (scrolled past)
        setShowStickyHeader(!entry.isIntersecting);
      },
      {
        threshold: 0,
        rootMargin: '0px 0px 0px 0px',
      }
    );

    if (sentinelRef) {
      observer.observe(sentinelRef);
    }

    return () => {
      if (sentinelRef) {
        observer.unobserve(sentinelRef);
      }
    };
  }, []);

  useEffect(() => {
    initializeQuotes();
    initializeSettings();
    initializePomodoro();
    initializeConcepts();
  }, [initializeQuotes, initializeSettings, initializePomodoro, initializeConcepts]);

  // Show welcome modal on first visit
  useEffect(() => {
    if (!settingsLoading && !hasSeenOnboarding) {
      setIsWelcomeOpen(true);
    }
  }, [settingsLoading, hasSeenOnboarding]);

  // Auto-refresh quotes based on interval setting
  useEffect(() => {
    // If interval is 0 (manual), don't set up auto-refresh
    if (quoteChangeInterval === 0) {
      return;
    }

    // Set up interval timer (convert seconds to milliseconds)
    const intervalId = setInterval(() => {
      refreshQuote();
    }, quoteChangeInterval * 1000);

    // Cleanup on unmount or when interval changes
    return () => {
      clearInterval(intervalId);
    };
  }, [quoteChangeInterval, refreshQuote, lastManualRefresh]);

  useClickOutside([stickyMenuRef, floatingMenuRef], () => setIsMenuOpen(false));

  const handleCloseWelcome = async () => {
    setIsWelcomeOpen(false);
    await updateSettings({ hasSeenOnboarding: true });
  };

  const handleOpenPomodoro = () => {
    window.location.hash = 'pomodoro';
  };

  // Preload Pomodoro background images on hover (current + next)
  const preloadPomodoroImage = useCallback(() => {
    if (pomodoroImagePreloaded.current) {
      return;
    }
    pomodoroImagePreloaded.current = true;
    preloadImages(focusModeImageCategory).catch((error: unknown) =>
      logger.warn('Could not preload the Pomodoro images', { error })
    );
  }, [focusModeImageCategory]);

  const handleOpenInsights = () => {
    setIsMenuOpen(false);
    window.location.hash = 'insights';
  };

  const handleOpenGoals = () => {
    setIsMenuOpen(false);
    window.location.hash = 'goals';
  };

  const handleOpenQuoteManagement = () => {
    setIsMenuOpen(false);
    window.location.hash = 'quotes';
  };

  const handleOpenConcepts = () => {
    setIsMenuOpen(false);
    window.location.hash = 'concepts';
  };

  const handleOpenSettings = () => {
    setIsMenuOpen(false);
    setSettingsOpening({});
  };

  const handleOpenSyncSettings = () => {
    setIsMenuOpen(false);
    setSettingsOpening({ section: CLOUD_SYNC_SECTION_ID });
  };

  const handleOpenInboxSettings = () => {
    setSettingsOpening({ section: INBOX_SECTION_ID });
  };

  const handleOpenIntegrations = () => {
    setSettingsOpening({ section: INTEGRATIONS_SECTION_ID });
  };

  const handleOpenShortcuts = () => {
    setIsMenuOpen(false);
    shortcutUi?.openCheatSheet();
  };

  useShortcutAction('settings', handleOpenSettings);
  useShortcutAction('focus', () => {
    useFocusModeStore.getState().enterFocusMode();
    window.location.hash = 'pomodoro';
  });

  const handleToggleThemeSwitcher = () => {
    updateSettings({ showThemeSwitcher: !showThemeSwitcher });
  };

  const { time, period } = formatClockTime(currentTime, timeFormat);
  const greeting = getGreeting(currentTime);
  const longDate = formatLongDate(currentTime);

  const renderNavControls = (menuRef: React.RefObject<HTMLDivElement | null>) => (
    <>
      {pomodoroStatus !== 'idle' ? (
        <ActivePomodoroWidget />
      ) : (
        <button
          type="button"
          onClick={handleOpenPomodoro}
          onMouseEnter={preloadPomodoroImage}
          className="group relative flex items-center gap-2 px-4 py-2.5 bg-surface/80 backdrop-blur-sm text-primary rounded-full shadow-md hover:shadow-lg hover:scale-105 transition-all"
          title="Start Pomodoro Timer"
        >
          <Timer className="w-5 h-5 text-primary-600" />
          <span className="hidden sm:inline text-sm font-medium text-primary">Pomodoro</span>
        </button>
      )}

      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          aria-expanded={isMenuOpen}
          aria-haspopup="menu"
          className="p-2.5 bg-surface/80 backdrop-blur-sm text-primary rounded-full shadow-md hover:shadow-lg hover:scale-110 transition-all"
          title="Menu"
        >
          <Settings className="w-5 h-5" />
        </button>

        {isMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-48 bg-surface-elevated rounded-lg shadow-xl border border-border overflow-hidden"
          >
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenGoals}
              className="w-full flex items-center gap-3 px-4 py-3 text-primary hover:bg-surface-variant transition-colors"
            >
              <Flag className="w-5 h-5 text-primary-600" />
              <span className="text-sm font-medium">Goals</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenQuoteManagement}
              className="w-full flex items-center gap-3 px-4 py-3 text-primary hover:bg-surface-variant transition-colors border-t border-divider"
            >
              <BookMarked className="w-5 h-5 text-primary-600" />
              <span className="text-sm font-medium">Manage Quotes</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenConcepts}
              className="w-full flex items-center gap-3 px-4 py-3 text-primary hover:bg-surface-variant transition-colors border-t border-divider"
            >
              <Brain className="w-5 h-5 text-primary-600" />
              <span className="text-sm font-medium">Concepts</span>
              <ConceptDueBadge count={conceptDueCount} />
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenInsights}
              className="w-full flex items-center gap-3 px-4 py-3 text-primary hover:bg-surface-variant transition-colors border-t border-divider"
            >
              <BarChart3 className="w-5 h-5 text-primary-600" />
              <span className="text-sm font-medium">View Insights</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleToggleThemeSwitcher}
              className="w-full flex items-center gap-3 px-4 py-3 text-primary hover:bg-surface-variant transition-colors border-t border-divider"
            >
              <PanelRight className="w-5 h-5 text-primary-600" />
              <span className="text-sm font-medium">Theme Switcher</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenShortcuts}
              className="w-full flex items-center gap-3 px-4 py-3 text-primary hover:bg-surface-variant transition-colors border-t border-divider"
            >
              <Keyboard className="w-5 h-5 text-primary-600" />
              <span className="text-sm font-medium">Shortcuts</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleOpenSettings}
              className="w-full flex items-center gap-3 px-4 py-3 text-primary hover:bg-surface-variant transition-colors border-t border-divider"
            >
              <Settings className="w-5 h-5 text-primary-600" />
              <span className="text-sm font-medium">Settings</span>
            </button>
            <SyncMenuFooter onOpenSettings={handleOpenSyncSettings} />
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="min-h-screen w-full overflow-y-auto relative">
      <div
        className={`fixed top-0 left-0 z-50 bg-background/50 backdrop-blur-md border-b border-border/20 shadow-sm transition-all duration-300 ${
          showStickyHeader
            ? 'translate-y-0 opacity-100'
            : '-translate-y-full opacity-0 pointer-events-none'
        }`}
        inert={!showStickyHeader}
        style={{
          right: showThemeSwitcher ? '320px' : '0',
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-2xl sm:text-3xl font-bold text-primary tabular-nums">
                  {time}
                </span>
                {period && <span className="text-sm font-medium text-secondary">{period}</span>}
              </div>

              <div className="hidden md:flex flex-col">
                <span className="text-sm font-medium text-primary">{greeting}</span>
                <span className="text-xs text-secondary">{longDate}</span>
              </div>

              <GoalButton />
            </div>

            <nav aria-label="Main navigation" className="flex items-center gap-density-sm">
              {renderNavControls(stickyMenuRef)}
            </nav>
          </div>
        </div>
      </div>

      <div
        className={cn(
          'w-full flex flex-col items-center px-density-md py-density-lg relative',
          (quoteDisplayMode === 'hidden' || quoteDisplayMode === 'bottom') && 'min-h-screen'
        )}
      >
        <div
          className={`absolute top-4 left-4 sm:top-8 sm:left-8 z-40 transition-all duration-300 ${
            showStickyHeader ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          inert={showStickyHeader}
        >
          <div className="flex items-center gap-density-sm">
            <GoalButton />
            {showQuickLinks && quickLinksPosition === 'left' && <QuickLinksWidget />}
            {showNotes && notesPosition === 'left' && <NotesWidget />}
            {showInbox && inboxOffered && inboxPosition === 'left' && (
              <InboxWidget onOpenSettings={handleOpenInboxSettings} />
            )}
            {weatherPosition === 'left' && <WeatherWidget />}
            {worldClockPosition === 'left' && <WorldClockWidget />}
            <AddWidgetChip />
          </div>
        </div>

        <nav
          aria-label="Main navigation"
          className={`absolute top-4 right-4 sm:top-8 sm:right-8 flex items-center gap-density-sm z-40 transition-all duration-300 ${
            showStickyHeader ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          inert={showStickyHeader}
        >
          {showQuickLinks && quickLinksPosition === 'right' && <QuickLinksWidget />}
          {showNotes && notesPosition === 'right' && <NotesWidget />}
          {showInbox && inboxOffered && inboxPosition === 'right' && (
            <InboxWidget onOpenSettings={handleOpenInboxSettings} />
          )}
          {weatherPosition === 'right' && <WeatherWidget />}
          {worldClockPosition === 'right' && <WorldClockWidget />}
          {renderNavControls(floatingMenuRef)}
        </nav>

        {whatsNew.isVisible && (
          <div
            className={`absolute top-6 left-1/2 hidden -translate-x-1/2 sm:top-9 lg:block z-30 transition-opacity duration-300 ${
              showStickyHeader ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
            inert={showStickyHeader}
          >
            <WhatsNewNotice onSeen={whatsNew.markSeen} />
          </div>
        )}

        <div ref={headerSentinelRef} className="h-1 flex-shrink-0" aria-hidden="true" />

        {(quoteDisplayMode === 'bottom' || quoteDisplayMode === 'hidden') &&
          focusPosition !== 'top' && <div className="flex-1" />}

        <div className="w-full max-w-7xl mx-auto space-y-density-xl flex-shrink-0">
          {showClock && <Clock />}

          {quoteDisplayMode !== 'hidden' && quoteDisplayMode !== 'bottom' && (
            <div className="flex justify-center">
              <ConceptRotation
                onAdd={() => setIsAddConceptOpen(true)}
                onManualRefresh={() => setLastManualRefresh(Date.now())}
                fallback={
                  <QuoteDisplay
                    onManualRefresh={() => setLastManualRefresh(Date.now())}
                    enableSpaceShortcut
                    variant={quoteDisplayMode === 'compact' ? 'compact' : 'normal'}
                  />
                }
              />
            </div>
          )}

          <div className="max-w-4xl mx-auto">
            <GoalsSection notionHost={notionHost} onOpenIntegrations={handleOpenIntegrations} />
          </div>

          {conceptNudge.isVisible && (
            <div className="flex justify-center">
              <ConceptNudge
                onAdd={() => setIsAddConceptOpen(true)}
                onDismiss={conceptNudge.onDismiss}
              />
            </div>
          )}
        </div>

        {(quoteDisplayMode === 'bottom' || quoteDisplayMode === 'hidden') &&
          focusPosition !== 'bottom' && <div className="flex-1" />}

        {quoteDisplayMode === 'bottom' && (
          <div className="pt-8 pb-4 w-full flex-shrink-0">
            <div className="flex justify-center">
              <ConceptRotation
                onAdd={() => setIsAddConceptOpen(true)}
                onManualRefresh={() => setLastManualRefresh(Date.now())}
                fallback={
                  <QuoteDisplay
                    onManualRefresh={() => setLastManualRefresh(Date.now())}
                    enableSpaceShortcut
                    variant="compact"
                    position="bottom"
                  />
                }
              />
            </div>
          </div>
        )}
      </div>

      <ReminderWidget />

      <SettingsModal
        returnFocusRef={showStickyHeader ? stickyMenuRef : floatingMenuRef}
        isOpen={settingsOpening !== null}
        onClose={() => setSettingsOpening(null)}
        extraSections={extraSections}
        initialSection={settingsOpening?.section}
        initialQuery={settingsOpening?.query}
      />

      <Modal
        isOpen={isAddConceptOpen}
        onClose={() => setIsAddConceptOpen(false)}
        title="Add a concept"
        size="2xl"
      >
        <ConceptForm
          onSuccess={() => setIsAddConceptOpen(false)}
          onCancel={() => setIsAddConceptOpen(false)}
        />
      </Modal>

      <WelcomeModal
        isOpen={isWelcomeOpen}
        onClose={handleCloseWelcome}
        onSignIn={syncController === null ? undefined : handleOpenSyncSettings}
      />

      <ReviewPromptModal
        isOpen={reviewPrompt.isOpen}
        onReview={reviewPrompt.onReview}
        onLater={reviewPrompt.onLater}
        onDismiss={reviewPrompt.onDismiss}
      />
    </div>
  );
};
