import type { WeatherLocation } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { useSettingsStore } from '../../stores/settings-store';
import { useWeatherStore } from '../../stores/weather-store';
import { describeLocation, MIN_SEARCH_QUERY_LENGTH, shortLocation } from '../../utils/weather';

/** Long enough that typing a city name is one lookup, short enough to feel instant. */
const DEBOUNCE_MS = 300;

const INPUT_CLASS =
  'w-full pl-9 pr-9 py-2 text-sm bg-surface-variant border border-border rounded-lg text-primary placeholder:text-secondary focus:outline-none focus:ring-2 focus:ring-primary-500/40';

const FOCUS_RING =
  'rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40';

function placesFound(count: number): string {
  return count === 1 ? '1 place found' : `${count} places found`;
}

/**
 * The chosen city as one line that opens a city search when clicked. `text` is the weather
 * popover's header; `row` is the picker and Settings line with a Change label.
 */
export const WeatherLocationPicker: React.FC<{
  display?: 'row' | 'text';
  onEditingChange?: (editing: boolean) => void;
}> = ({ display = 'row', onEditingChange }) => {
  const location = useWeatherStore((state) => state.location);
  const results = useWeatherStore((state) => state.searchResults);
  const isSearching = useWeatherStore((state) => state.isSearching);
  const searchError = useWeatherStore((state) => state.searchError);
  const searchedFor = useWeatherStore((state) => state.searchedFor);
  const search = useWeatherStore((state) => state.search);
  const clearSearch = useWeatherStore((state) => state.clearSearch);
  const setLocation = useWeatherStore((state) => state.setLocation);
  const unitsPreference = useSettingsStore((state) => state.settings.weatherUnits);

  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const lineRef = useRef<HTMLButtonElement | null>(null);
  const returnFocus = useRef(false);
  const listId = useId();

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_SEARCH_QUERY_LENGTH) {
      clearSearch();
      return;
    }
    const timer = setTimeout(() => {
      search(trimmed);
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [query, search, clearSearch]);

  useEffect(() => {
    setHighlighted(0);
  }, [results]);

  useEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false;
      lineRef.current?.focus();
    }
  }, [editing]);

  const setEditingState = (next: boolean) => {
    setEditing(next);
    onEditingChange?.(next);
  };

  const stopEditing = () => {
    setQuery('');
    returnFocus.current = true;
    setEditingState(false);
  };

  const handleSelect = (place: WeatherLocation) => {
    stopEditing();
    return setLocation(place, unitsPreference);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && editing) {
      event.stopPropagation();
      stopEditing();
    } else if (event.key === 'ArrowDown' && results.length > 0) {
      event.preventDefault();
      setHighlighted((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp' && results.length > 0) {
      event.preventDefault();
      setHighlighted((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === 'Enter' && results[highlighted]) {
      event.preventDefault();
      handleSelect(results[highlighted]);
    }
  };

  // Gated on the lookup for *this* query having finished. Checking only "not searching and
  // no results" declared the city unknown during the whole debounce, so someone typing
  // "Vilnius" was told it does not exist for every letter of it.
  const trimmed = query.trim();
  const showEmptyState =
    trimmed.length >= MIN_SEARCH_QUERY_LENGTH &&
    !isSearching &&
    searchError === null &&
    searchedFor === trimmed &&
    results.length === 0;

  // The debounce only fires on a *change* to the query, so after a transient failure
  // the text is already right and nothing would re-run without this.
  const handleRetry = () => search(trimmed);

  if (location !== null && !editing) {
    return (
      <button
        ref={lineRef}
        type="button"
        onClick={() => setEditingState(true)}
        aria-label={`Change location, now ${describeLocation(location)}`}
        title={describeLocation(location)}
        className={cn(
          'group flex min-w-0 items-center text-left transition-colors',
          FOCUS_RING,
          display === 'text'
            ? 'gap-1 text-xs leading-snug text-secondary hover:text-primary'
            : 'w-full gap-2 text-sm text-secondary hover:text-primary'
        )}
      >
        <MapPin
          className={cn(
            'flex-shrink-0',
            display === 'text'
              ? 'h-3 w-3 opacity-70 group-hover:opacity-100'
              : 'h-4 w-4 text-primary-600 dark:text-primary-400'
          )}
        />
        <span className="truncate">{shortLocation(location)}</span>
        {display === 'row' && (
          <span className="ml-auto flex-shrink-0 text-xs group-hover:text-primary">Change</span>
        )}
      </button>
    );
  }

  const active = results[highlighted];
  const clearOrCancel = () => {
    if (query !== '') {
      setQuery('');
    } else {
      stopEditing();
    }
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary" />
        <input
          type="text"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          // biome-ignore lint/a11y/noAutofocus: the field only appears after Change was clicked
          autoFocus={editing}
          placeholder={location !== null ? shortLocation(location) : 'Search for a city'}
          aria-label="Search for a city"
          className={INPUT_CLASS}
        />
        {isSearching ? (
          <Loader2
            data-testid="location-search-spinner"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary animate-spin"
          />
        ) : (
          editing && (
            <button
              type="button"
              onClick={clearOrCancel}
              aria-label={query !== '' ? 'Clear search' : 'Keep current location'}
              className={cn(
                'absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-primary transition-colors',
                FOCUS_RING
              )}
            >
              <X className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {results.length > 0
          ? placesFound(results.length)
          : showEmptyState
            ? 'No places found.'
            : ''}
      </p>

      {searchError !== null && (
        <p className="flex items-center gap-2 text-xs text-error">
          <span>{searchError}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="underline underline-offset-2 hover:text-primary transition-colors"
          >
            Try again
          </button>
        </p>
      )}

      {showEmptyState && (
        <p aria-hidden="true" className="text-xs text-secondary">
          No places found. Try the city's name alone.
        </p>
      )}

      {results.length > 0 && (
        <div
          id={listId}
          role="listbox"
          aria-label="Places"
          className="flex flex-col rounded-lg border border-border overflow-hidden"
        >
          {results.map((place, index) => (
            <div
              key={place.id}
              id={`${listId}-${place.id}`}
              role="option"
              aria-selected={index === highlighted}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleSelect(place)}
              onMouseEnter={() => setHighlighted(index)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  handleSelect(place);
                }
              }}
              tabIndex={-1}
              className={cn(
                'cursor-pointer px-3 py-2 text-sm text-primary transition-colors',
                index === highlighted && 'bg-surface-variant'
              )}
            >
              {describeLocation(place)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
