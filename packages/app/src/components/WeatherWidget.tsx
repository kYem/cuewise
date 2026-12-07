import {
  formatForecastDay,
  formatForecastHour,
  formatTemperature,
  formatWeatherAge,
  resolveDayRange,
  resolveWeatherUnits,
  sampleForecastHours,
  toLocalIso,
  upcomingForecastDays,
  WEATHER_STALE_MS,
  type WeatherConditionKind,
  type WeatherSnapshot,
  type WeatherUnits,
  weatherAgeMs,
} from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import {
  ChevronDown,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudOff,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useClickOutside } from '../hooks/useClickOutside';
import { useOnReconnect } from '../hooks/useOnReconnect';
import { useStaleRefresh } from '../hooks/useStaleRefresh';
import { useSettingsStore } from '../stores/settings-store';
import { useWeatherStore } from '../stores/weather-store';
import { CHIP_CLASS } from './chip-class';
import { WeatherLocationPicker } from './settings/WeatherLocationPicker';

const DAY_ICONS: Record<WeatherConditionKind, React.ComponentType<{ className?: string }>> = {
  clear: Sun,
  'partly-cloudy': CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  thunderstorm: CloudLightning,
  unknown: Cloud,
};

function conditionIcon(
  condition: WeatherConditionKind,
  isDay: boolean
): React.ComponentType<{ className?: string }> {
  if (!isDay && condition === 'clear') {
    return Moon;
  }
  return DAY_ICONS[condition] ?? Cloud;
}

const CONDITION_LABELS: Record<WeatherConditionKind, string> = {
  clear: 'Clear',
  'partly-cloudy': 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  snow: 'Snow',
  thunderstorm: 'Thunderstorm',
  unknown: 'Unavailable',
};

// Scrolls inside itself on a short window; the floor keeps a few rows reachable on any height.
const DAY_LIST_CLASS = 'mt-1 max-h-[max(9rem,calc(100dvh-24rem))] overflow-y-auto';

const WeatherPopover: React.FC<{ snapshot: WeatherSnapshot; alignRight: boolean }> = ({
  snapshot,
  alignRight,
}) => {
  const lastFetch = useWeatherStore((state) => state.lastFetch);
  const isLoading = useWeatherStore((state) => state.inFlight !== null);
  const error = useWeatherStore((state) => state.error);
  const refresh = useWeatherStore((state) => state.refresh);
  const unitsPreference = useSettingsStore((state) => state.settings.weatherUnits);
  const timeFormat = useSettingsStore((state) => state.settings.timeFormat);
  const [showDays, setShowDays] = useState(false);
  const [editingCity, setEditingCity] = useState(false);

  const { current } = snapshot;
  const Icon = conditionIcon(current.condition, current.isDay);
  const nowLocal = toLocalIso(new Date(), snapshot.timezone);
  const hours = sampleForecastHours(snapshot.hours, nowLocal);
  const range = resolveDayRange(snapshot, nowLocal);
  const days = upcomingForecastDays(snapshot.daily, nowLocal);
  // Today alone would only repeat the high and low already above it.
  const hasDays = days.length > 1;
  const age = formatWeatherAge(lastFetch);

  return (
    <div
      role="dialog"
      aria-label="Weather details"
      className={cn(
        'absolute top-full mt-2 z-50 w-64 rounded-2xl border border-border bg-surface-elevated backdrop-blur-xl shadow-xl p-4',
        alignRight ? 'right-0' : 'left-0'
      )}
    >
      <div className={cn('flex items-start justify-between gap-2', !editingCity && 'mb-3')}>
        <WeatherLocationPicker display="text" onEditingChange={setEditingCity} />
        {!editingCity && (
          <button
            type="button"
            onClick={() => refresh({ unitsPreference })}
            disabled={isLoading}
            title={age === null ? 'Refresh weather' : `Updated ${age}. Refresh weather`}
            aria-label={age === null ? 'Refresh weather' : `Refresh weather, updated ${age}`}
            className="flex flex-shrink-0 items-center gap-1 rounded-md text-[10px] leading-snug text-secondary tabular-nums hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:opacity-50"
          >
            {age !== null && <span aria-hidden="true">{age}</span>}
            <RefreshCw className={cn('w-3 h-3', isLoading && 'animate-spin')} />
          </button>
        )}
      </div>

      {!editingCity && (
        <>
          <div className="flex items-center gap-3 pb-3 border-b border-divider">
            <Icon className="w-9 h-9 text-primary-600" />
            <div className="flex-1">
              <div className="text-3xl font-bold text-primary leading-none">
                {formatTemperature(current.temperature)}
              </div>
              <div className="text-xs text-secondary mt-1">
                {CONDITION_LABELS[current.condition]}
                {current.apparentTemperature !== null &&
                  ` · feels like ${formatTemperature(current.apparentTemperature)}`}
              </div>
            </div>
            <div className="text-right text-xs font-medium text-primary">
              {range.isTomorrow && <div className="text-[10px] text-secondary">Tomorrow</div>}
              <div>H {formatTemperature(range.high)}</div>
              <div className="text-secondary">L {formatTemperature(range.low)}</div>
            </div>
          </div>

          {hours.length > 0 && (
            <div className="flex justify-between pt-3" data-testid="forecast-strip">
              {hours.map((hour) => {
                const HourIcon = conditionIcon(hour.condition, hour.isDay);
                return (
                  <div key={hour.time} className="text-center">
                    <div className="text-xs font-bold text-primary">
                      {formatTemperature(hour.temperature)}
                    </div>
                    <HourIcon className="w-3.5 h-3.5 mx-auto my-0.5 text-secondary" />
                    <div className="text-[10px] text-secondary">
                      {formatForecastHour(hour.time, timeFormat)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {hasDays && (
            <div className="mt-3 pt-2 border-t border-divider">
              <button
                type="button"
                onClick={() => setShowDays((shown) => !shown)}
                aria-expanded={showDays}
                className="flex w-full items-center justify-between text-[10px] font-medium text-secondary hover:text-primary transition-colors"
              >
                {days.length}-day forecast
                <ChevronDown
                  aria-hidden="true"
                  className={cn('w-3.5 h-3.5 transition-transform', showDays && 'rotate-180')}
                />
              </button>
              {showDays && (
                <ul aria-label="Daily forecast" className={DAY_LIST_CLASS}>
                  {days.map((day) => {
                    const DayIcon = conditionIcon(day.condition, true);
                    const probability = day.precipitationProbability ?? 0;
                    return (
                      <li key={day.date} className="flex items-center gap-2 py-1 text-xs">
                        <span className="flex-1 text-primary">
                          {formatForecastDay(day.date, nowLocal)}
                        </span>
                        <DayIcon className="w-3.5 h-3.5 text-secondary" />
                        <span className="sr-only">{CONDITION_LABELS[day.condition]}</span>
                        <span className="w-9 shrink-0 text-right font-medium text-secondary tabular-nums">
                          {probability > 0 && (
                            <span title="Peak hourly chance of precipitation">
                              <span className="sr-only">Peak hourly chance of precipitation: </span>
                              {probability}%
                            </span>
                          )}
                        </span>
                        <span className="w-8 text-right font-bold text-primary tabular-nums">
                          {formatTemperature(day.high)}
                        </span>
                        <span className="w-8 text-right text-secondary tabular-nums">
                          {formatTemperature(day.low)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {error !== null && (
            <p role="alert" className="mt-3 pt-2 border-t border-divider text-[10px] text-error">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
};

/**
 * Ambient weather chip for the new tab (ENG-18).
 *
 * Renders nothing without a location, and never blocks page render — weather must not
 * become a second ENG-77. Three states: a skeleton while the first reading loads, a retry
 * chip if that first reading failed, and the last good reading kept through any later
 * failure, with the error shown in the popover beside it. A reading that ages past
 * `WEATHER_STALE_MS` is refetched while the tab is visible.
 */
export const WeatherWidget: React.FC = () => {
  const showWeather = useSettingsStore((state) => state.settings.showWeather);
  const unitsPreference = useSettingsStore((state) => state.settings.weatherUnits);
  const position = useSettingsStore((state) => state.settings.weatherPosition);
  const location = useWeatherStore((state) => state.location);
  const snapshot = useWeatherStore((state) => state.snapshot);
  const lastFetch = useWeatherStore((state) => state.lastFetch);
  const error = useWeatherStore((state) => state.error);
  const isFetching = useWeatherStore((state) => state.inFlight !== null);
  const initialize = useWeatherStore((state) => state.initialize);
  const refresh = useWeatherStore((state) => state.refresh);
  const refreshIfDue = useWeatherStore((state) => state.refreshIfDue);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const unitsRef = useRef(unitsPreference);
  const requestedUnitsRef = useRef<WeatherUnits | null>(null);
  const previousPreferenceRef = useRef(unitsPreference);
  const wasShowingRef = useRef(showWeather);
  const pendingUserChangeRef = useRef(false);

  useEffect(() => {
    unitsRef.current = unitsPreference;
  }, [unitsPreference]);

  // Null stands the timer down: no reading yet, chip off, or a fetch running — the last
  // because the store drops a matching request and the hook would count it as its attempt.
  const readingToAge = showWeather && !isFetching ? lastFetch : null;
  // Through the store, so this timer and the mount refresh spend one budget that outlives the
  // route changes remounting this widget.
  useStaleRefresh(readingToAge, WEATHER_STALE_MS, () => refreshIfDue(unitsPreference));
  // Straight to refresh: the shared retry budget would hold a failed fetch for the full window.
  useOnReconnect(() => {
    const age = weatherAgeMs(lastFetch);
    if (
      showWeather &&
      location !== null &&
      !isFetching &&
      (age === null || age > WEATHER_STALE_MS)
    ) {
      void refresh({ silent: true, unitsPreference });
    }
  });

  // Reads the preference off a ref so changing units doesn't re-run the storage load;
  // the effect below owns that case.
  useEffect(() => {
    if (showWeather) {
      initialize(unitsRef.current);
    }
  }, [showWeather, initialize]);

  // A reading is stored in whatever units it was fetched in, so changing the setting has
  // to refetch or the chip keeps showing the old scale. Each success replaces `snapshot`,
  // which re-runs this effect — so remember what was asked for, or a reply that doesn't
  // match (a proxy or provider fault) would refetch forever.
  useEffect(() => {
    const wanted = resolveWeatherUnits(unitsPreference);
    // A change the user just made deserves a toast if its refetch fails; a mismatch that
    // was simply already there does not. It counts as theirs only if the widget was
    // already on — settings hydration flips `showWeather` and the scale together on a
    // fresh tab, and that is nobody's action.
    if (previousPreferenceRef.current !== unitsPreference && wasShowingRef.current) {
      pendingUserChangeRef.current = true;
    }
    previousPreferenceRef.current = unitsPreference;
    wasShowingRef.current = showWeather;
    if (!showWeather || snapshot === null) {
      // Deliberately leaves the change pending: the refetch it wants happens on a later
      // pass, and consuming it here is what made the second change of a session silent.
      return;
    }
    if (snapshot.units === wanted) {
      // Back in sync, so forget what was asked for: a later mismatch is the user changing
      // their mind, not the reply-loop this guard exists to stop. Without this, a scale
      // whose refetch once failed could never be asked for again this page.
      requestedUnitsRef.current = null;
      pendingUserChangeRef.current = false;
      return;
    }
    if (requestedUnitsRef.current === wanted) {
      return;
    }
    requestedUnitsRef.current = wanted;
    const silent = !pendingUserChangeRef.current;
    pendingUserChangeRef.current = false;
    refresh({ silent, unitsPreference });
  }, [showWeather, snapshot, unitsPreference, refresh]);

  useClickOutside(containerRef, () => setIsOpen(false), isOpen);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!showWeather || location === null) {
    return null;
  }

  if (snapshot === null) {
    // With nothing cached there is no popover to open, so the chip itself has to carry
    // the failure and the retry — otherwise a first fetch that fails leaves a pulsing
    // skeleton with no explanation, on every new tab, forever.
    if (error !== null && !isFetching) {
      return (
        <button
          type="button"
          onClick={() => refresh({ unitsPreference })}
          aria-label={`Weather unavailable: ${error}. Select to retry.`}
          title={error}
          className={CHIP_CLASS}
        >
          <CloudOff className="w-5 h-5 text-secondary" />
          <span className="text-sm font-medium text-secondary">Retry</span>
        </button>
      );
    }
    return (
      <div
        className={cn(CHIP_CLASS, 'animate-pulse')}
        aria-hidden="true"
        data-testid="weather-skeleton"
      >
        <span className="h-5 w-5 rounded-full bg-surface-variant" />
        <span className="h-3 w-8 rounded bg-surface-variant" />
      </div>
    );
  }

  // Read off the snapshot, not the preference: between a units change and its refetch
  // the two disagree, and the announced scale must match the number on screen.
  const units = snapshot.units;
  const Icon = conditionIcon(snapshot.current.condition, snapshot.current.isDay);
  const temperature = formatTemperature(snapshot.current.temperature);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Weather in ${location.name}: ${temperature} ${units === 'imperial' ? 'Fahrenheit' : 'Celsius'}, ${CONDITION_LABELS[snapshot.current.condition]}`}
        title={`${location.name} · ${CONDITION_LABELS[snapshot.current.condition]}`}
        className={CHIP_CLASS}
      >
        <Icon className="w-5 h-5 text-primary-600" />
        <span className="text-sm font-bold text-primary tabular-nums">{temperature}</span>
        <span className="hidden sm:inline text-xs font-medium text-secondary">{location.name}</span>
      </button>

      {isOpen && <WeatherPopover snapshot={snapshot} alignRight={position === 'right'} />}
    </div>
  );
};
