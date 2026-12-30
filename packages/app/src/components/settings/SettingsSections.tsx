import {
  ALL_FOCUS_IMAGE_CATEGORIES,
  type ConceptCadence,
  type ConceptFraming,
  type FocusImageCategory,
  type FocusPosition,
  formatHourMinute,
  getStorage,
  HABIT_HISTORY_SYNC_NOTICE,
  logger,
  POMODORO_DURATION_BOUNDS,
  type PomodoroCompanion,
  type QuoteDisplayMode,
  type ReminderPanelLayout,
  type SettingsLogLevel,
  type TimeFormat,
  type WeatherUnitsPreference,
} from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  Bell,
  ChevronRight,
  Headphones,
  House,
  ImageIcon,
  Maximize2,
  Music,
  RotateCcw,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import type React from 'react';
import { Fragment, useEffect, useState } from 'react';
import { useTapToConfirm } from '../../hooks/useTapToConfirm';
import { useQuoteStore } from '../../stores/quote-store';
import { type SyncUiStatus, useSyncController } from '../../sync/sync-controller';
import { isCalendarFeatureEnabled } from '../../utils/google-calendar';
import { playSound } from '../../utils/sounds';
import { CornerToggle } from '../widgets/CornerToggle';
import {
  cornerPatch,
  type HomeWidget,
  type HomeWidgetKey,
  offeredHomeWidgets,
  widgetPatch,
} from '../widgets/widget-catalog';
import { BackgroundEffectControls } from './BackgroundEffectControls';
import { CustomBackgroundPicker } from './CustomBackgroundPicker';
import { PresetGrid } from './PresetGrid';
import {
  Segmented,
  SelectControl,
  SettingDivider,
  SettingRow,
  SettingSubgroup,
  Stepper,
  Switch,
} from './SettingControls';
import { quoteIntervalToSeconds } from './settings-interval';
import { settingsMatch } from './settings-match';
import type { SettingsSectionProps } from './settings-types';
import { PlayButton, SOUND_OPTIONS } from './sound-controls';
import { TEST_NOTIFICATION_ROW, TestNotificationRow } from './TestNotificationRow';
import { ThumbPicker } from './ThumbPicker';
import { matchesPreset, pomodoroWorkStep, TIMER_PRESETS, usesDuration } from './timer-presets';
import { WeatherLocationPicker } from './WeatherLocationPicker';
import { WorldClockSettings } from './WorldClockSettings';

const BACKGROUND_THEME_WORDS = ALL_FOCUS_IMAGE_CATEGORIES.join(' ');

const CHROME_SYNC_HELP = `The older sync, through your Chrome profile; Account & Sync replaces it. Syncs custom quotes, goals, and reminders across browsers where you're signed in. Built-in quotes stay local; sync is limited to 100KB total and 8KB per item. ${HABIT_HISTORY_SYNC_NOTICE}`;

const LOG_LEVELS: { value: SettingsLogLevel; label: string }[] = [
  { value: 'none', label: 'Off' },
  { value: 'error', label: 'Errors only' },
  { value: 'warn', label: 'Warnings' },
  { value: 'info', label: 'Info' },
  { value: 'debug', label: 'Debug (verbose)' },
];

const QUOTE_DISPLAY_OPTIONS: { value: QuoteDisplayMode; label: string }[] = [
  { value: 'normal', label: 'Top' },
  { value: 'compact', label: 'Compact' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'hidden', label: 'Off' },
];

const FOCUS_POSITION_OPTIONS: { value: FocusPosition; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Center' },
  { value: 'bottom', label: 'Bottom' },
];

const TIME_FORMAT_OPTIONS: { value: TimeFormat; label: string }[] = [
  { value: '12h', label: '2:30 PM' },
  { value: '24h', label: '14:30' },
];

const WEATHER_UNITS_OPTIONS: { value: WeatherUnitsPreference; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'metric', label: '°C' },
  { value: 'imperial', label: '°F' },
];

const REMINDER_LAYOUT_OPTIONS: { value: ReminderPanelLayout; label: string }[] = [
  { value: 'composed', label: 'Composed' },
  { value: 'agenda', label: 'Agenda' },
];

const QUOTE_UNIT_OPTIONS: { value: 'sec' | 'min'; label: string }[] = [
  { value: 'sec', label: 'sec' },
  { value: 'min', label: 'min' },
];

const CONCEPT_FRAMING_OPTIONS: { value: ConceptFraming; label: string }[] = [
  { value: 'ambient', label: 'Ambient' },
  { value: 'queue', label: 'Due queue' },
];

const CONCEPT_CADENCE_OPTIONS: { value: ConceptCadence; label: string }[] = [
  { value: 'every', label: 'Every tab' },
  { value: 'third', label: '1 in 3' },
  { value: 'ten', label: '1 in 10' },
  { value: 'off', label: 'Off' },
];

const QUOTE_INTERVALS = [
  { value: 0, label: 'Manual' },
  { value: 10, label: '10s' },
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
  { value: 300, label: '5m' },
  { value: 1800, label: '30m' },
  { value: 3600, label: '1h' },
];

function intervalLabel(seconds: number): string {
  if (seconds === 0) {
    return 'manual';
  }
  if (seconds < 60) {
    return `${seconds}s`;
  }
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return remaining > 0 ? `${minutes}m ${remaining}s` : `${minutes}m`;
  }
  const hours = Math.floor(seconds / 3600);
  const remainingMinutes = Math.floor((seconds % 3600) / 60);
  return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

function hourLabel(hour: number, timeFormat: TimeFormat): string {
  if (timeFormat === '12h') {
    return formatHourMinute(hour);
  }
  return `${String(hour).padStart(2, '0')}:00`;
}

/* Timer */
const timerRows = {
  timerPresets: {
    label: 'Timer presets',
    help: 'Focus and breaks, one timer, or count up',
    keywords:
      'pomodoro preset rhythm classic deep work quick sprint session recipe plain timer once stopwatch count up',
  },
  workDuration: {
    label: 'Work duration',
    keywords: 'pomodoro focus session length minutes custom customize timings',
  },
  shortBreak: {
    label: 'Short break',
    keywords: 'pomodoro break duration minutes custom customize timings',
  },
  longBreak: {
    label: 'Long break',
    keywords: 'pomodoro break duration minutes custom customize timings',
  },
  longBreakAfter: {
    label: 'Long break after',
    help: 'Number of work sessions before a long break',
    keywords: 'pomodoro sessions interval custom customize timings',
  },
  companion: {
    label: 'Companion',
    help: 'What shows beside the timer',
    keywords: 'pomodoro companion quote calendar agenda schedule beside timer up next',
  },
};

function TimerSection({ s, set, filter }: SettingsSectionProps) {
  const isCustom =
    s.timerMode === 'pomodoro' && !TIMER_PRESETS.some((preset) => matchesPreset(s, preset));
  const usesWork = usesDuration(s.timerMode, 'pomodoroWorkDuration');
  const usesBreaks = usesDuration(s.timerMode, 'pomodoroBreakDuration');
  const [expanded, setExpanded] = useState(isCustom);
  const searching = filter.trim().length > 0;
  return (
    <div>
      <SettingRow stack {...timerRows.timerPresets} filter={filter}>
        <PresetGrid s={s} onApply={set} />
      </SettingRow>
      {!searching && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-2 py-3 text-sm font-medium text-primary"
          >
            <ChevronRight aria-hidden="true" className={cn('h-4 w-4', expanded && 'rotate-90')} />
            Customize timings
          </button>
          {isCustom && !expanded && (
            <span className="text-xs text-tertiary">
              {s.pomodoroWorkDuration} min work · {s.pomodoroBreakDuration} min short break ·{' '}
              {s.pomodoroLongBreakDuration} min long break
            </span>
          )}
        </div>
      )}
      {(expanded || searching) && (
        <div>
          <div inert={!usesWork} className={cn(!usesWork && 'opacity-35')}>
            <SettingRow {...timerRows.workDuration} filter={filter}>
              <Stepper
                label="work duration"
                value={s.pomodoroWorkDuration}
                min={POMODORO_DURATION_BOUNDS.pomodoroWorkDuration.min}
                max={POMODORO_DURATION_BOUNDS.pomodoroWorkDuration.max}
                step={pomodoroWorkStep(s.pomodoroWorkDuration)}
                unit="min"
                onChange={(v) => set({ pomodoroWorkDuration: v })}
              />
            </SettingRow>
          </div>
          <div inert={!usesBreaks} className={cn(!usesBreaks && 'opacity-35')}>
            <SettingRow {...timerRows.shortBreak} filter={filter}>
              <Stepper
                label="short break"
                value={s.pomodoroBreakDuration}
                min={POMODORO_DURATION_BOUNDS.pomodoroBreakDuration.min}
                max={POMODORO_DURATION_BOUNDS.pomodoroBreakDuration.max}
                unit="min"
                onChange={(v) => set({ pomodoroBreakDuration: v })}
              />
            </SettingRow>
            <SettingRow {...timerRows.longBreak} filter={filter}>
              <Stepper
                label="long break"
                value={s.pomodoroLongBreakDuration}
                min={POMODORO_DURATION_BOUNDS.pomodoroLongBreakDuration.min}
                max={POMODORO_DURATION_BOUNDS.pomodoroLongBreakDuration.max}
                step={5}
                unit="min"
                onChange={(v) => set({ pomodoroLongBreakDuration: v })}
              />
            </SettingRow>
            <SettingRow {...timerRows.longBreakAfter} filter={filter}>
              <Stepper
                label="long break after"
                value={s.pomodoroLongBreakInterval}
                min={POMODORO_DURATION_BOUNDS.pomodoroLongBreakInterval.min}
                max={POMODORO_DURATION_BOUNDS.pomodoroLongBreakInterval.max}
                unit="sessions"
                onChange={(v) => set({ pomodoroLongBreakInterval: v })}
              />
            </SettingRow>
          </div>
        </div>
      )}
      {isCalendarFeatureEnabled() && (
        <>
          <SettingDivider />
          <SettingRow {...timerRows.companion} filter={filter}>
            <Segmented
              value={s.pomodoroCompanion}
              options={[
                { value: 'quote', label: 'Quote' },
                { value: 'calendar', label: 'Calendar' },
                { value: 'both', label: 'Both' },
              ]}
              onChange={(v) => set({ pomodoroCompanion: v as PomodoroCompanion })}
            />
          </SettingRow>
        </>
      )}
    </div>
  );
}

/* Sound & music */

const SOUNDS_SEARCH = 'Sounds & playlists configure ambient sounds playlists';

const soundRows = {
  startSound: {
    label: 'Start sound',
    help: 'Played when a session starts',
    keywords: 'notification chime bell audio digital gentle',
  },
  completionSound: {
    label: 'Completion sound',
    help: 'Played when a session completes — work or break',
    keywords: 'notification chime bell audio finish',
  },
  sessionNotification: {
    label: 'Session notification',
    help: 'A system notification when a session ends. Reminders always notify.',
    keywords: 'notification notify alert pomodoro session complete popup',
  },
  focusMusic: {
    label: 'Focus music',
    help: 'Play YouTube playlists during Pomodoro sessions',
    keywords: 'youtube playlist lofi ambient breaks',
  },
  autoStartWithTimer: {
    label: 'Auto-start with timer',
    help: 'Music begins when you start a session',
    keywords: 'music play automatically',
  },
  keepPlayingOnBreaks: {
    label: 'Keep playing on breaks',
    keywords: 'music breaks continue',
  },
};

function SoundSection({ s, set, filter, onOpenSoundsPanel }: SettingsSectionProps) {
  return (
    <div>
      <SettingRow {...soundRows.startSound} filter={filter}>
        <div className="flex items-center gap-2">
          <SelectControl
            label="Start sound"
            value={s.pomodoroStartSound}
            options={SOUND_OPTIONS}
            className="w-[130px]"
            onChange={(v) => set({ pomodoroStartSound: v })}
          />
          <PlayButton
            sound={s.pomodoroStartSound}
            onPlay={() => playSound(s.pomodoroStartSound, 'start')}
          />
        </div>
      </SettingRow>
      <SettingRow {...soundRows.completionSound} filter={filter}>
        <div className="flex items-center gap-2">
          <SelectControl
            label="Completion sound"
            value={s.pomodoroCompletionSound}
            options={SOUND_OPTIONS}
            className="w-[130px]"
            onChange={(v) => set({ pomodoroCompletionSound: v })}
          />
          <PlayButton
            sound={s.pomodoroCompletionSound}
            onPlay={() => playSound(s.pomodoroCompletionSound, 'completion')}
          />
        </div>
      </SettingRow>
      <SettingRow {...soundRows.sessionNotification} filter={filter}>
        <Switch
          label="Session notification"
          checked={s.enableNotifications}
          onChange={(v) => set({ enableNotifications: v })}
        />
      </SettingRow>
      <SettingDivider />
      <SettingRow {...soundRows.focusMusic} filter={filter}>
        <Switch
          label="Focus music"
          checked={s.pomodoroMusicEnabled}
          onChange={(v) => set({ pomodoroMusicEnabled: v })}
        />
      </SettingRow>
      {s.pomodoroMusicEnabled && (
        <SettingSubgroup>
          <SettingRow {...soundRows.autoStartWithTimer} filter={filter}>
            <Switch
              label="Auto-start with timer"
              checked={s.pomodoroMusicAutoStart}
              onChange={(v) => set({ pomodoroMusicAutoStart: v })}
            />
          </SettingRow>
          <SettingRow {...soundRows.keepPlayingOnBreaks} filter={filter}>
            <Switch
              label="Keep playing on breaks"
              checked={s.pomodoroMusicPlayDuringBreaks}
              onChange={(v) => set({ pomodoroMusicPlayDuringBreaks: v })}
            />
          </SettingRow>
          {settingsMatch(filter, SOUNDS_SEARCH) && (
            <button
              type="button"
              onClick={onOpenSoundsPanel}
              className="my-1.5 flex items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-primary transition-colors hover:bg-surface-variant"
            >
              <Music className="h-3.5 w-3.5" />
              Sounds &amp; playlists
              <ArrowRight className="h-3 w-3 text-tertiary" />
            </button>
          )}
        </SettingSubgroup>
      )}
    </div>
  );
}

/* Background */
const backgroundRows = {
  background: {
    label: 'Background',
    help: 'High-quality photos from Unsplash. Shown on the Glass theme, and in focus mode on any theme.',
    keywords: `image category ${BACKGROUND_THEME_WORDS} glass wallpaper scenic photo unsplash`,
  },
  yourOwnImage: {
    label: 'Your own image',
    help: "Use a picture of your own instead. It's stored on this device and never uploaded.",
    keywords: 'custom background wallpaper upload own photo picture personal image',
  },
  readability: {
    label: 'Readability',
    help: 'Dim or blur the background so your quote and goals stay easy to read over any photo.',
    keywords: 'dim brightness blur darken readability contrast background image effects',
  },
};

function BackgroundSection({ s, set, filter }: SettingsSectionProps) {
  return (
    <div>
      <SettingRow stack {...backgroundRows.background} filter={filter}>
        <ThumbPicker
          value={s.focusModeImageCategory}
          onChange={(v: FocusImageCategory) => set({ focusModeImageCategory: v })}
        />
      </SettingRow>
      <SettingRow stack {...backgroundRows.yourOwnImage} filter={filter}>
        <CustomBackgroundPicker />
      </SettingRow>
      <SettingRow stack {...backgroundRows.readability} filter={filter}>
        <BackgroundEffectControls />
      </SettingRow>
    </div>
  );
}

// Also carries the gated rows' terms: with focus mode off those rows don't render, and a
// search for one of them would otherwise open the section onto an empty panel.
const FOCUS_TOGGLE_KEYWORDS = 'fullscreen enable quote goal auto enter';

/* Focus mode */
const focusRows = {
  focusMode: {
    label: 'Focus mode',
    help: 'Adds a fullscreen button to the timer',
    keywords: FOCUS_TOGGLE_KEYWORDS,
  },
  showQuote: {
    label: 'Show quote',
    keywords: 'quote overlay focus',
  },
  showCurrentGoal: {
    label: 'Show current goal',
    help: 'Your next task under the timer — tick it off without leaving focus.',
    keywords: 'goal task focusing progress complete',
  },
  autoEnterOnStart: {
    label: 'Auto-enter on start',
    help: 'Enter focus mode whenever a work session starts',
    keywords: 'automatic fullscreen',
  },
};

function FocusSection({ s, set, filter }: SettingsSectionProps) {
  return (
    <div>
      <SettingRow {...focusRows.focusMode} filter={filter}>
        <Switch
          label="Focus mode"
          checked={s.focusModeEnabled}
          onChange={(v) => set({ focusModeEnabled: v })}
        />
      </SettingRow>
      {s.focusModeEnabled && (
        <SettingSubgroup>
          <SettingRow {...focusRows.showQuote} filter={filter}>
            <Switch
              label="Show quote"
              checked={s.focusModeShowQuote}
              onChange={(v) => set({ focusModeShowQuote: v })}
            />
          </SettingRow>
          <SettingRow {...focusRows.showCurrentGoal} filter={filter}>
            <Switch
              label="Show current goal"
              checked={s.focusModeShowGoal}
              onChange={(v) => set({ focusModeShowGoal: v })}
            />
          </SettingRow>
          <SettingRow {...focusRows.autoEnterOnStart} filter={filter}>
            <Switch
              label="Auto-enter on start"
              checked={s.focusModeAutoEnter}
              onChange={(v) => set({ focusModeAutoEnter: v })}
            />
          </SettingRow>
        </SettingSubgroup>
      )}
    </div>
  );
}

/* Custom quote-interval editor (clamped 10s–1h) */
type QuoteIntervalProps = Pick<SettingsSectionProps, 's' | 'set' | 'filter'>;

const homeRows = {
  customInterval: {
    label: 'Custom interval',
    help: 'Anything from 10 seconds to 1 hour',
    keywords: 'custom interval seconds minutes',
  },
  newQuoteEvery: {
    label: 'New quote every',
    help: 'Manual means quotes change only when you tap refresh',
    keywords: 'quote interval rotate refresh auto change custom seconds minutes',
  },
  timeFormat: {
    label: 'Time format',
    keywords: '12 hour 24 hour clock am pm',
  },
  location: {
    label: 'Location',
    keywords: 'weather city town place location search',
  },
  units: {
    label: 'Units',
    keywords: 'weather celsius fahrenheit units',
  },
  cities: {
    label: 'Cities',
    keywords: 'world clock city time zone timezone add remove rename',
  },
  quoteDisplay: {
    label: 'Quote display',
    help: 'Where quotes appear on the home page',
    keywords: 'quotes position normal compact bottom hidden',
  },
  goalsPosition: {
    label: 'Goals position',
    help: 'Vertical position of the goals section',
    keywords: 'focus position layout top center bottom',
  },
  animateTransitions: {
    label: 'Animate transitions',
    help: 'Slot-machine style animation when quotes change',
    keywords: 'quote animation motion',
  },
  conceptCards: {
    label: 'Concept cards',
    help: 'Resurface saved concepts for spaced-repetition review on the new tab',
    keywords: 'recall spaced repetition flashcards concepts learning definitions',
  },
  surfacing: {
    label: 'Surfacing',
    help: 'Calmly mix one in (ambient), or clear a due pile (queue)',
    keywords: 'ambient queue surfacing framing',
  },
  howOften: {
    label: 'How often',
    help: 'How often a due card appears in the rotation — press C to swap',
    keywords: 'cadence frequency how often tabs shortcut key c swap',
  },
  activeRecall: {
    label: 'Active recall',
    help: 'Hide the definition until you reveal it',
    keywords: 'active recall reveal grade quiz definition',
  },
  recallOnBreaks: {
    label: 'Recall on breaks',
    help: 'Offer up to three due cards beside the timer on Pomodoro breaks',
    keywords: 'pomodoro break recall review rest timer',
  },
};

function QuoteIntervalControl({ s, set, filter }: QuoteIntervalProps) {
  const interval = s.quoteChangeInterval;
  const isPreset = QUOTE_INTERVALS.some((option) => option.value === interval);
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const [unit, setUnit] = useState<'sec' | 'min'>(
    interval >= 60 && interval % 60 === 0 ? 'min' : 'sec'
  );
  const showCustom = customOpen || !isPreset;
  const display = unit === 'min' ? Math.round(interval / 60) : interval;

  const commit = (raw: string) => {
    const seconds = quoteIntervalToSeconds(raw, unit);
    if (seconds !== null) {
      set({ quoteChangeInterval: seconds });
    }
  };

  return (
    <>
      <SettingRow stack {...homeRows.newQuoteEvery} filter={filter}>
        <div className="flex flex-wrap gap-2">
          {QUOTE_INTERVALS.map((option) => {
            const active = !showCustom && interval === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setCustomOpen(false);
                  set({ quoteChangeInterval: option.value });
                }}
                className={chipClass(active)}
              >
                {option.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCustomOpen(true)}
            className={chipClass(showCustom)}
          >
            Custom…
          </button>
        </div>
      </SettingRow>
      {showCustom && (
        <SettingSubgroup>
          <SettingRow
            {...homeRows.customInterval}
            label={`${homeRows.customInterval.label} — every ${intervalLabel(interval)}`}
            filter={filter}
          >
            <div className="flex items-center gap-2">
              <input
                key={`${unit}:${interval}`}
                type="number"
                min={unit === 'min' ? 1 : 10}
                max={unit === 'min' ? 60 : 3600}
                defaultValue={display}
                onBlur={(e) => commit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commit((e.target as HTMLInputElement).value);
                  }
                }}
                className="w-20 rounded-lg border border-border bg-surface px-3 py-2 text-center text-sm font-medium text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              <Segmented value={unit} onChange={setUnit} options={QUOTE_UNIT_OPTIONS} />
            </div>
          </SettingRow>
        </SettingSubgroup>
      )}
    </>
  );
}

function chipClass(active: boolean): string {
  return cn(
    'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
    active
      ? 'border-transparent bg-primary-fill text-on-primary-fill'
      : 'border-border bg-surface text-secondary hover:bg-surface-variant hover:text-primary'
  );
}

/* Home screen */
// Off the gated list, not the raw catalog, so a future gated widget can't get a switch here on a
// build that cannot render it. Matches the picker exactly: anything switchable on from there has
// to be switchable off from here.
export function settingsHomeWidgets(): readonly HomeWidget[] {
  return offeredHomeWidgets();
}

type SubgroupRenderer = (
  props: Pick<SettingsSectionProps, 's' | 'set' | 'filter'>
) => React.ReactNode;

const HOME_SUBGROUPS: Partial<Record<HomeWidgetKey, SubgroupRenderer>> = {
  showClock: ({ s, set, filter }) => (
    <SettingRow {...homeRows.timeFormat} filter={filter}>
      <Segmented
        value={s.timeFormat}
        onChange={(v) => set({ timeFormat: v })}
        options={TIME_FORMAT_OPTIONS}
      />
    </SettingRow>
  ),
  showWeather: ({ s, set, filter }) => (
    <>
      <SettingRow {...homeRows.location} filter={filter}>
        <WeatherLocationPicker />
      </SettingRow>
      <SettingRow {...homeRows.units} filter={filter}>
        <Segmented
          value={s.weatherUnits}
          options={WEATHER_UNITS_OPTIONS}
          onChange={(v) => set({ weatherUnits: v })}
        />
      </SettingRow>
    </>
  ),
  showWorldClock: ({ s, set, filter }) => (
    <SettingRow {...homeRows.cities} filter={filter} stack>
      <WorldClockSettings zones={s.worldClocks} onChange={(v) => set({ worldClocks: v })} />
    </SettingRow>
  ),
};

function widgetRow(widget: HomeWidget) {
  const keywords = widget.position
    ? `${widget.keywords} ${widget.label} position corner left right`
    : widget.keywords;
  return { label: widget.label, help: widget.help, keywords };
}

function WidgetCorner({
  widget,
  s,
  set,
}: { widget: HomeWidget } & Pick<SettingsSectionProps, 's' | 'set'>) {
  const key = widget.position;
  if (!s[widget.key] || !key) {
    return null;
  }
  if (widget.where(s) === 'Center') {
    return <span className="text-xs text-tertiary">Center</span>;
  }
  return (
    <CornerToggle
      label={`${widget.label} position`}
      value={s[key]}
      onChange={(corner) => set(cornerPatch(key, corner))}
    />
  );
}

function HomeSection({ s, set, filter }: SettingsSectionProps) {
  const quotesVisible = s.quoteDisplayMode !== 'hidden';
  const goalsPositionVisible = s.quoteDisplayMode === 'bottom' || s.quoteDisplayMode === 'hidden';

  return (
    <div>
      {settingsHomeWidgets().map((widget) => {
        const renderSubgroup = HOME_SUBGROUPS[widget.key];
        return (
          <Fragment key={widget.key}>
            <SettingRow {...widgetRow(widget)} filter={filter}>
              <div className="flex items-center gap-3">
                <WidgetCorner widget={widget} s={s} set={set} />
                <Switch
                  label={widget.label}
                  checked={s[widget.key]}
                  onChange={(v) => set(widgetPatch(widget.key, v))}
                />
              </div>
            </SettingRow>
            {s[widget.key] && renderSubgroup && (
              <SettingSubgroup>{renderSubgroup({ s, set, filter })}</SettingSubgroup>
            )}
          </Fragment>
        );
      })}
      <SettingDivider />
      <SettingRow {...homeRows.quoteDisplay} filter={filter}>
        <Segmented
          value={s.quoteDisplayMode}
          options={QUOTE_DISPLAY_OPTIONS}
          onChange={(v) => set({ quoteDisplayMode: v })}
        />
      </SettingRow>
      {goalsPositionVisible && (
        <SettingRow {...homeRows.goalsPosition} filter={filter}>
          <Segmented
            value={s.focusPosition}
            options={FOCUS_POSITION_OPTIONS}
            onChange={(v) => set({ focusPosition: v })}
          />
        </SettingRow>
      )}
      {quotesVisible && (
        <>
          <QuoteIntervalControl s={s} set={set} filter={filter} />
          <SettingRow {...homeRows.animateTransitions} filter={filter}>
            <Switch
              label="Animate transitions"
              checked={s.enableQuoteAnimation}
              onChange={(v) => set({ enableQuoteAnimation: v })}
            />
          </SettingRow>
        </>
      )}
      <SettingDivider />
      <SettingRow {...homeRows.conceptCards} filter={filter}>
        <Switch
          label="Concept cards"
          checked={s.conceptCardsEnabled}
          onChange={(v) => set({ conceptCardsEnabled: v })}
        />
      </SettingRow>
      {s.conceptCardsEnabled && (
        <SettingSubgroup>
          <SettingRow {...homeRows.surfacing} filter={filter}>
            <Segmented
              value={s.conceptFraming}
              options={CONCEPT_FRAMING_OPTIONS}
              onChange={(v) => set({ conceptFraming: v })}
            />
          </SettingRow>
          <SettingRow {...homeRows.howOften} filter={filter}>
            <Segmented
              value={s.conceptCadence}
              options={CONCEPT_CADENCE_OPTIONS}
              onChange={(v) => set({ conceptCadence: v })}
            />
          </SettingRow>
          <SettingRow {...homeRows.activeRecall} filter={filter}>
            <Switch
              label="Active recall"
              checked={s.conceptActiveRecall}
              onChange={(v) => set({ conceptActiveRecall: v })}
            />
          </SettingRow>
          <SettingRow {...homeRows.recallOnBreaks} filter={filter}>
            <Switch
              label="Recall on breaks"
              checked={s.conceptBreakRecall}
              onChange={(v) => set({ conceptBreakRecall: v })}
            />
          </SettingRow>
        </SettingSubgroup>
      )}
    </div>
  );
}

/* Goals & alerts */
const goalsRows = {
  remindersLayout: {
    label: 'Reminders layout',
    help: 'How the reminders panel is arranged — Composed (habits + timeline) or Agenda (time rail)',
    keywords: 'reminders layout composed agenda timeline panel habits',
  },
  celebrateCompletions: {
    label: 'Celebrate completions',
    help: "A short animation when you finish a session or all of today's goals",
    keywords: 'confetti celebration animation wins',
  },
  carryGoalsToTomorrow: {
    label: 'Carry goals to tomorrow',
    help: 'Offer to move incomplete goals to tomorrow after your end of day',
    keywords: 'goal transfer incomplete move',
  },
  endOfDay: {
    label: 'End of day',
    help: 'The carry-over option appears on incomplete goals after this time',
    keywords: 'time evening schedule',
  },
  autoRollDueTasks: {
    label: 'Auto-roll due tasks',
    help: 'Move incomplete tasks into Today when their due date arrives',
    keywords: 'due date deadline overdue roll today automatic',
  },
};

function GoalsSection({ s, set, filter }: SettingsSectionProps) {
  return (
    <div>
      <TestNotificationRow filter={filter} />
      <SettingRow {...goalsRows.remindersLayout} filter={filter}>
        <Segmented
          value={s.reminderPanelLayout}
          options={REMINDER_LAYOUT_OPTIONS}
          onChange={(v) => set({ reminderPanelLayout: v })}
        />
      </SettingRow>
      <SettingDivider />
      <SettingRow {...goalsRows.celebrateCompletions} filter={filter}>
        <Switch
          label="Celebrate completions"
          checked={s.celebrationsEnabled}
          onChange={(v) => set({ celebrationsEnabled: v })}
        />
      </SettingRow>
      <SettingDivider />
      <SettingRow {...goalsRows.carryGoalsToTomorrow} filter={filter}>
        <Switch
          label="Carry goals to tomorrow"
          checked={s.enableGoalTransfer}
          onChange={(v) => set({ enableGoalTransfer: v })}
        />
      </SettingRow>
      {s.enableGoalTransfer && (
        <SettingSubgroup>
          <SettingRow {...goalsRows.endOfDay} filter={filter}>
            <SelectControl
              label="End of day"
              value={String(s.goalTransferTime)}
              className="w-[120px]"
              options={Array.from({ length: 24 }, (_, i) => ({
                value: String(i),
                label: hourLabel(i, s.timeFormat),
              }))}
              onChange={(v) => set({ goalTransferTime: Number(v) })}
            />
          </SettingRow>
        </SettingSubgroup>
      )}
      <SettingDivider />
      <SettingRow {...goalsRows.autoRollDueTasks} filter={filter}>
        <Switch
          label="Auto-roll due tasks"
          checked={s.autoRollDueTasks}
          onChange={(v) => set({ autoRollDueTasks: v })}
        />
      </SettingRow>
    </div>
  );
}

const RESET_ROW = {
  label: 'Reset all settings',
  keywords: 'reset defaults reset to defaults restore',
};

const RESET_QUOTES_ROW = {
  label: 'Reset quotes',
  keywords: 'reset quotes defaults restore delete custom',
};

function ResetRow({
  label,
  help,
  action,
  onConfirm,
}: {
  label: string;
  help: string;
  action: string;
  onConfirm: () => void;
}) {
  const { confirming, tap } = useTapToConfirm(onConfirm);
  return (
    <div className="flex min-h-[40px] items-center justify-between gap-6 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-medium text-primary">{label}</span>
        <span className="text-xs leading-snug text-tertiary">{help}</span>
      </div>
      <button
        type="button"
        onClick={tap}
        className={cn(
          'flex flex-none items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
          confirming
            ? 'border-error bg-error text-white'
            : 'border-border bg-surface text-error hover:bg-surface-variant'
        )}
      >
        <RotateCcw className="h-3.5 w-3.5" />
        {confirming ? 'Tap again to confirm' : action}
      </button>
    </div>
  );
}

/* Advanced */
const advancedRows = {
  chromeSync: {
    label: 'Chrome sync (older)',
    help: CHROME_SYNC_HELP,
    keywords: 'chrome sync cloud cross device storage',
  },
  consoleLogs: {
    label: 'Console logs',
    help: 'What appears in the developer console. Higher levels include all lower ones.',
    keywords: 'debug log level developer verbose',
  },
};

function AdvancedSection({ s, set, filter, onReset }: SettingsSectionProps) {
  const resetAllQuotes = useQuoteStore((state) => state.resetAllQuotes);
  const syncController = useSyncController();
  const [syncStatus, setSyncStatus] = useState<SyncUiStatus>(
    () => syncController?.getStatus() ?? 'off'
  );

  useEffect(() => {
    if (!syncController) {
      return undefined;
    }
    setSyncStatus(syncController.getStatus());
    return syncController.subscribe(setSyncStatus);
  }, [syncController]);

  // Chrome sync rides on chrome.storage.sync; local-only backends (the macOS app,
  // dev/web) have no sync area, so hide the toggle rather than show an inert one.
  const syncSupported = getStorage().supportsSync;
  // Gate the legacy Chrome-sync toggle whenever Cloud Sync is not off — in error/needs_reauth it's
  // still enrolled and owns local storage, so the two systems must never fight over it.
  const syncManagedByCloudSync = syncController !== null && syncStatus !== 'off';

  return (
    <div>
      {syncSupported && (
        <SettingRow {...advancedRows.chromeSync} filter={filter}>
          <Switch
            label="Chrome sync"
            checked={s.syncEnabled}
            disabled={syncManagedByCloudSync}
            onChange={(v) => set({ syncEnabled: v })}
          />
        </SettingRow>
      )}
      {syncSupported && syncManagedByCloudSync && (
        <p className="-mt-1 mb-2 text-xs text-tertiary">Managed by Account & Sync</p>
      )}
      <SettingRow {...advancedRows.consoleLogs} filter={filter}>
        <SelectControl
          label="Console logs"
          value={s.logLevel}
          options={LOG_LEVELS}
          className="w-[170px]"
          onChange={(v) => set({ logLevel: v })}
        />
      </SettingRow>
      <SettingDivider />
      {settingsMatch(filter, RESET_QUOTES_ROW.label, RESET_QUOTES_ROW.keywords) && (
        <ResetRow
          label={RESET_QUOTES_ROW.label}
          help="Deletes every quote, including your own, and restores the defaults."
          action="Reset quotes"
          onConfirm={() => {
            resetAllQuotes().catch((error: unknown) =>
              logger.error('Could not reset quotes', error)
            );
          }}
        />
      )}
      {settingsMatch(filter, RESET_ROW.label, RESET_ROW.keywords) && (
        <ResetRow
          label={RESET_ROW.label}
          help="Restores every setting to its default value. Notes and quick links are kept."
          action="Reset to defaults"
          onConfirm={onReset}
        />
      )}
    </div>
  );
}

/** Section identifiers, also the routing keys for the sidebar nav. */
export const SECTION_IDS = [
  'timer',
  'sound',
  'background',
  'focus',
  'home',
  'goals',
  'advanced',
] as const;
// The built-in sections' nav keys (module-internal; hosts may use any string id).
type BuiltInSectionId = (typeof SECTION_IDS)[number];

export interface SettingsSection {
  // Open union: the built-in literals stay as autocomplete suggestions, but any host id
  // (e.g. macOS "posture") is accepted too — `& {}` just stops the union collapsing to
  // plain `string`. Typos aren't caught here (every string is valid); that's enforced on
  // SETTINGS_SECTIONS below, whose element id must be a BuiltInSectionId.
  id: BuiltInSectionId | (string & {});
  label: string;
  icon: LucideIcon;
  component: React.FC<SettingsSectionProps>;
  /** Search terms that surface this section. */
  terms: string;
  rows?: readonly { label: string; help?: string; keywords?: string }[];
  /** Services here that need a Cuewise account; Account & Sync names and links only these. */
  accountServices?: readonly string[];
  /** Shown apart at the foot of the nav, outside the scrolling list. */
  pinned?: boolean;
  /** Nothing here saves on change, so the footer's autosave note would mislead. */
  manualSave?: boolean;
}

export function sectionMatches(section: SettingsSection, query: string): boolean {
  return (
    settingsMatch(query, section.label, section.terms) ||
    (section.rows?.some((row) => settingsMatch(query, row.label, row.help, row.keywords)) ?? false)
  );
}

/** Every section in nav order: built-ins, then the host's, with pinned ones last. */
export function allSettingsSections(extraSections?: readonly SettingsSection[]): SettingsSection[] {
  const sections = [...SETTINGS_SECTIONS, ...(extraSections ?? [])];
  return [...sections.filter((sec) => !sec.pinned), ...sections.filter((sec) => sec.pinned)];
}

/** The sections a search shows, in the given order except a section the query names leads. */
export function searchSections(
  sections: readonly SettingsSection[],
  query: string
): SettingsSection[] {
  const named = (sec: SettingsSection) => settingsMatch(query, sec.label);
  return sections
    .filter((sec) => sectionMatches(sec, query))
    .sort((a, b) => Number(named(b)) - Number(named(a)));
}

// Built-in sections: the tighter `id: BuiltInSectionId` element type makes a mistyped
// id a compile error here (the open SettingsSection.id can't catch that by design).
export const SETTINGS_SECTIONS: (SettingsSection & { id: BuiltInSectionId })[] = [
  {
    id: 'timer',
    rows: Object.values(timerRows),
    label: 'Timer',
    icon: Timer,
    component: TimerSection,
    terms:
      'timer pomodoro work duration short break long break sessions recipe preset classic deep sprint custom minutes',
  },
  {
    id: 'sound',
    rows: [...Object.values(soundRows), { label: SOUNDS_SEARCH }],
    label: 'Sound & music',
    icon: Headphones,
    component: SoundSection,
    terms:
      'sound music start completion chime bell digital gentle youtube playlist lofi ambient breaks session notification',
  },
  {
    id: 'background',
    rows: Object.values(backgroundRows),
    label: 'Background',
    icon: ImageIcon,
    component: BackgroundSection,
    terms: `background wallpaper photo image unsplash ${BACKGROUND_THEME_WORDS} glass scenic custom own picture readability dim brightness blur darken contrast`,
  },
  {
    id: 'focus',
    rows: Object.values(focusRows),
    label: 'Focus mode',
    icon: Maximize2,
    component: FocusSection,
    terms: 'focus mode fullscreen quote goal auto enter',
  },
  {
    id: 'home',
    get rows() {
      return [...Object.values(homeRows), ...settingsHomeWidgets().map(widgetRow)];
    },
    label: 'Home screen',
    icon: House,
    component: HomeSection,
    // A getter, so the widget rows this build offers are searchable and no others.
    get terms() {
      const widgetTerms = settingsHomeWidgets().map((w) => `${w.label} ${w.keywords}`);
      return `home screen clock time format 12 24 quote display compact bottom hidden goals position interval rotate animate concept cards recall spaced repetition flashcards learning definitions surfacing cadence pomodoro break ${widgetTerms.join(' ')}`;
    },
  },
  {
    id: 'goals',
    rows: [...Object.values(goalsRows), TEST_NOTIFICATION_ROW],
    label: 'Goals & alerts',
    icon: Bell,
    component: GoalsSection,
    terms:
      'goals alerts notifications test notification send test celebrate completions carry transfer tomorrow end of day reminders layout composed agenda timeline panel',
  },
  {
    id: 'advanced',
    rows: [...Object.values(advancedRows), RESET_QUOTES_ROW, RESET_ROW],
    label: 'Advanced',
    icon: SlidersHorizontal,
    component: AdvancedSection,
    terms: 'advanced chrome sync cloud console logs debug level reset defaults restore quotes',
  },
];
