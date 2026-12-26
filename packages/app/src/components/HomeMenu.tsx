import { type AnnouncedRelease, APP_LINKS } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import {
  ArrowUpRight,
  BarChart3,
  BookMarked,
  Brain,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Flag,
  Keyboard,
  Lightbulb,
  type LucideIcon,
  Megaphone,
  MessageCircle,
  PanelRight,
  Settings,
} from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useShortcutUi } from '../shortcuts/ShortcutProvider';
import { useSettingsStore } from '../stores/settings-store';
import { featureRequestUrl } from '../utils/feedback-url';
import { ConceptDueBadge } from './ConceptDueBadge';
import { SyncMenuFooter } from './SyncMenuFooter';

const ROW_CLASS =
  'w-full flex items-center gap-3 px-4 py-3 text-left text-primary hover:bg-surface-variant transition-colors border-t border-divider first:border-t-0';

interface MenuRowProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  children?: React.ReactNode;
}

const MenuRow: React.FC<MenuRowProps> = ({ icon: Icon, label, onClick, children }) => (
  <button type="button" role="menuitem" onClick={onClick} className={ROW_CLASS}>
    <Icon className="w-5 h-5 text-primary-600" />
    <span className="text-sm font-medium">{label}</span>
    {children}
  </button>
);

interface MenuLinkProps {
  icon: LucideIcon;
  label: string;
  href: string;
  onClick: () => void;
}

const MenuLink: React.FC<MenuLinkProps> = ({ icon: Icon, label, href, onClick }) => (
  <a
    role="menuitem"
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    onClick={onClick}
    className={ROW_CLASS}
  >
    <Icon className="w-5 h-5 text-primary-600" />
    <span className="text-sm font-medium">{label}</span>
    <ArrowUpRight className="ml-auto w-4 h-4 text-secondary" />
  </a>
);

export interface HomeMenuProps {
  conceptDueCount: number;
  /** The release to announce at the top of the menu; null once it has been read. */
  unreadRelease: AnnouncedRelease | null;
  onReadRelease: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenSyncSettings: () => void;
}

export const HomeMenu: React.FC<HomeMenuProps> = ({
  conceptDueCount,
  unreadRelease,
  onReadRelease,
  onClose,
  onOpenSettings,
  onOpenSyncSettings,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'main' | 'help'>('main');
  const showThemeSwitcher = useSettingsStore((state) => state.settings.showThemeSwitcher);
  const updateSettings = useSettingsStore((state) => state.updateSettings);
  const shortcutUi = useShortcutUi();

  const switchView = (next: 'main' | 'help') => {
    flushSync(() => setView(next));
    menuRef.current?.focus();
  };

  const closeThen = (action: () => void) => () => {
    onClose();
    action();
  };

  const goTo = (hash: string) =>
    closeThen(() => {
      window.location.hash = hash;
    });

  const readRelease = closeThen(onReadRelease);

  return (
    <div
      ref={menuRef}
      role="menu"
      tabIndex={-1}
      aria-label={view === 'help' ? 'Help' : 'Menu'}
      className="absolute right-0 mt-2 w-56 bg-surface-elevated rounded-lg shadow-xl border border-border overflow-hidden focus:outline-none"
    >
      {view === 'help' ? (
        <>
          <button
            type="button"
            role="menuitem"
            aria-label="Back to menu"
            onClick={() => switchView('main')}
            className={cn(ROW_CLASS, 'gap-2 text-secondary')}
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="text-sm font-medium">Help</span>
          </button>
          <MenuLink
            icon={Megaphone}
            label="What's new"
            href={APP_LINKS.whatsNew}
            onClick={readRelease}
          />
          <MenuRow
            icon={Keyboard}
            label="Shortcuts"
            onClick={closeThen(() => shortcutUi?.openCheatSheet())}
          >
            <span
              aria-hidden="true"
              className="ml-auto rounded border border-border px-1.5 text-xs text-secondary"
            >
              ?
            </span>
          </MenuRow>
          <MenuLink
            icon={MessageCircle}
            label="Support"
            href={APP_LINKS.support}
            onClick={onClose}
          />
          <MenuLink
            icon={Lightbulb}
            label="Request a feature"
            href={featureRequestUrl({ source: 'menu' })}
            onClick={onClose}
          />
        </>
      ) : (
        <>
          {unreadRelease !== null && (
            <a
              role="menuitem"
              href={APP_LINKS.whatsNew}
              target="_blank"
              rel="noopener noreferrer"
              onClick={readRelease}
              className={cn(ROW_CLASS, 'bg-primary-50')}
            >
              <Megaphone className="w-5 h-5 flex-none text-primary-600" />
              <span className="min-w-0">
                <span className="block text-sm font-medium">What's new</span>
                <span className="block text-xs text-secondary">{unreadRelease.headline}</span>
              </span>
              <span
                aria-hidden="true"
                className="ml-auto h-2 w-2 flex-none rounded-full bg-announce"
              />
            </a>
          )}
          <MenuRow icon={Flag} label="Goals" onClick={goTo('goals')} />
          <MenuRow icon={BookMarked} label="Manage Quotes" onClick={goTo('quotes')} />
          <MenuRow icon={Brain} label="Concepts" onClick={goTo('concepts')}>
            <ConceptDueBadge count={conceptDueCount} />
          </MenuRow>
          <MenuRow icon={BarChart3} label="View Insights" onClick={goTo('insights')} />
          <MenuRow
            icon={PanelRight}
            label="Theme Switcher"
            onClick={() => updateSettings({ showThemeSwitcher: !showThemeSwitcher })}
          />
          <MenuRow icon={CircleHelp} label="Help" onClick={() => switchView('help')}>
            <ChevronRight className="ml-auto w-4 h-4 text-secondary" />
          </MenuRow>
          <MenuRow icon={Settings} label="Settings" onClick={closeThen(onOpenSettings)} />
          <SyncMenuFooter onOpenSettings={closeThen(onOpenSyncSettings)} />
        </>
      )}
    </div>
  );
};
