import type { Settings } from '@cuewise/shared';
import { Calendar, Clock, CloudSun, Globe, LayoutGrid, Mail, NotebookPen } from 'lucide-react';
import type React from 'react';
import { inboxWidgetSources } from '../../inbox/inbox-widget';
import { isCalendarFeatureEnabled } from '../../utils/google-calendar';
import { WeatherSetupRow } from './WeatherSetupRow';
import { WorldClockSetupRow } from './WorldClockSetupRow';

export type HomeWidgetKey = Extract<
  keyof Settings,
  | 'showClock'
  | 'showQuickLinks'
  | 'showNotes'
  | 'showInbox'
  | 'showWeather'
  | 'showWorldClock'
  | 'newTabShowCalendar'
>;

/** What a widget may need beyond settings to draw: weather's city lives in its own store. */
export interface WidgetWorld {
  readonly hasWeatherLocation: boolean;
}

export interface HomeWidget {
  key: HomeWidgetKey;
  label: string;
  help: string;
  keywords: string;
  icon: React.ReactNode;
  where: (s: Settings) => 'Top left' | 'Top right' | 'Center';
  setup?: React.FC;
  /** What it needs besides its switch to draw anything; absent means the switch alone decides. */
  drawsContent?: (s: Settings, world: WidgetWorld) => boolean;
}

const iconClass = 'w-4 h-4 text-primary-600 dark:text-primary-400';

export const HOME_WIDGETS = [
  {
    key: 'showClock',
    label: 'Clock',
    help: 'Time, date, and greeting on the home page',
    keywords: 'time date greeting show format 12 24',
    icon: <Clock className={iconClass} />,
    where: () => 'Center',
  },
  {
    key: 'showQuickLinks',
    label: 'Quick links',
    help: 'Pinned shortcut tiles in the top-left of the home page',
    keywords: 'shortcut bookmark favicon links tiles pinned sites',
    icon: <LayoutGrid className={iconClass} />,
    where: () => 'Top left',
  },
  {
    key: 'showNotes',
    label: 'Notes',
    help: 'A scratchpad in the top-left of the home page, kept on this device unless Cloud Sync is on',
    keywords: 'notes scratchpad jot memo text note pad reminder scribble',
    icon: <NotebookPen className={iconClass} />,
    where: () => 'Top left',
  },
  {
    key: 'showInbox',
    label: 'Inbox',
    help: 'New mail from the inboxes you connect in Settings, in the top-left of the home page',
    keywords: 'inbox email mail resend gmail unread new messages',
    icon: <Mail className={iconClass} />,
    where: () => 'Top left',
  },
  {
    key: 'showWeather',
    label: 'Weather',
    help: "Current conditions and today's forecast, fetched through Cuewise's own proxy",
    keywords: 'weather temperature forecast rain sun location city climate',
    icon: <CloudSun className={iconClass} />,
    where: (s) => (s.weatherPosition === 'left' ? 'Top left' : 'Top right'),
    setup: WeatherSetupRow,
    drawsContent: (_s, world) => world.hasWeatherLocation,
  },
  {
    key: 'showWorldClock',
    label: 'World clock',
    help: 'Times in up to four other cities, worked out on your device',
    keywords: 'world clock time zone timezone city international offset abroad',
    icon: <Globe className={iconClass} />,
    where: (s) => {
      if (s.showClock) {
        return 'Center';
      }
      return s.worldClockPosition === 'left' ? 'Top left' : 'Top right';
    },
    setup: WorldClockSetupRow,
    drawsContent: (s) => s.worldClocks.length > 0,
  },
  {
    key: 'newTabShowCalendar',
    label: 'Calendar',
    help: 'A strip of your upcoming events on the home page',
    keywords: 'calendar events agenda schedule upcoming strip',
    icon: <Calendar className={iconClass} />,
    where: () => 'Center',
  },
] as const satisfies readonly HomeWidget[];

// So no surface offers a switch this build cannot render; folds the gate the same way
// calendar-visibility.ts does (featureEnabled defaults live, passed explicitly in tests).
export function offeredHomeWidgets(
  featureEnabled: boolean = isCalendarFeatureEnabled(),
  inboxOffered: boolean = inboxWidgetSources().length > 0
): readonly HomeWidget[] {
  return HOME_WIDGETS.filter(
    (widget) =>
      (featureEnabled || widget.key !== 'newTabShowCalendar') &&
      (inboxOffered || widget.key !== 'showInbox')
  );
}

export function isWidgetShowing(widget: HomeWidget, s: Settings, world: WidgetWorld): boolean {
  return s[widget.key] && (widget.drawsContent?.(s, world) ?? true);
}

export type WidgetPatch = Partial<Record<HomeWidgetKey, boolean>>;

export function widgetPatch(key: HomeWidgetKey, value: boolean): WidgetPatch {
  return { [key]: value };
}

// Fails to compile if HomeWidgetKey ever gains a key HOME_WIDGETS does not catalogue.
type UncataloguedKey = Exclude<HomeWidgetKey, (typeof HOME_WIDGETS)[number]['key']>;
export const _everyWidgetIsCatalogued: UncataloguedKey extends never ? true : never = true;
