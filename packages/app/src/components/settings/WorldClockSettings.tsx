import {
  addWorldClock,
  MAX_WORLD_CLOCK_LABEL,
  MAX_WORLD_CLOCKS,
  moveWorldClockUp,
  removeWorldClock,
  renameWorldClock,
  type WorldClockZone,
} from '@cuewise/shared';
import { ArrowUp, X } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';
import { WorldClockCityPicker } from './WorldClockCityPicker';

const ICON_BUTTON_CLASS =
  'p-1 rounded text-secondary hover:text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed';

/** `onSave` returns false when the cleaned label changes nothing, so the field shows the stored one. */
const LabelInput: React.FC<{ label: string; onSave: (label: string) => boolean }> = ({
  label,
  onSave,
}) => {
  const [draft, setDraft] = useState(label);
  const [shownLabel, setShownLabel] = useState(label);
  if (shownLabel !== label) {
    setShownLabel(label);
    setDraft(label);
  }
  const save = () => {
    if (!onSave(draft)) {
      setDraft(label);
    }
  };

  return (
    <input
      type="text"
      value={draft}
      maxLength={MAX_WORLD_CLOCK_LABEL}
      aria-label={`Label for ${label}`}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          save();
        }
        // Only an edit swallows Escape; an untouched field lets it close the settings.
        if (event.key === 'Escape' && draft !== label) {
          event.stopPropagation();
          setDraft(label);
        }
      }}
      onBlur={save}
      className="w-full bg-transparent text-sm text-primary focus:outline-none focus:ring-2 focus:ring-primary-500/40 rounded px-1"
    />
  );
};

/** `keepLast` stops the last city being removed, for an editor that would vanish without one. */
export const WorldClockSettings: React.FC<{
  zones: WorldClockZone[];
  onChange: (zones: WorldClockZone[]) => void;
  keepLast?: boolean;
}> = ({ zones, onChange, keepLast = false }) => {
  // Saves land asynchronously, so a second edit before the first comes back as `zones` must
  // build on the first, not on the stale prop.
  const pending = useRef(zones);
  const seen = useRef(zones);
  if (seen.current !== zones) {
    seen.current = zones;
    pending.current = zones;
  }
  const commit = (edit: (current: WorldClockZone[]) => WorldClockZone[]) => {
    const next = edit(pending.current);
    if (keepLast && next.length === 0) {
      return;
    }
    pending.current = next;
    onChange(next);
  };
  const rename = (id: string, label: string): boolean => {
    const before = pending.current.find((zone) => zone.id === id)?.label;
    const next = renameWorldClock(pending.current, id, label);
    if (next.find((zone) => zone.id === id)?.label === before) {
      return false;
    }
    commit(() => next);
    return true;
  };

  return (
    <div className="flex flex-col gap-2">
      {zones.map((zone, index) => (
        <div
          key={zone.id}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg border-2 border-divider"
        >
          <div className="flex-1 min-w-0">
            <LabelInput label={zone.label} onSave={(label) => rename(zone.id, label)} />
            <div className="px-1 text-xs text-tertiary truncate">{zone.timezone}</div>
          </div>
          <button
            type="button"
            onClick={() => commit((current) => moveWorldClockUp(current, zone.id))}
            disabled={index === 0}
            aria-label={`Move ${zone.label} up`}
            className={ICON_BUTTON_CLASS}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => commit((current) => removeWorldClock(current, zone.id))}
            disabled={keepLast && zones.length === 1}
            aria-label={`Remove ${zone.label}`}
            className={ICON_BUTTON_CLASS}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
      {zones.length < MAX_WORLD_CLOCKS ? (
        <WorldClockCityPicker
          onSelect={(pick) => commit((current) => addWorldClock(current, pick))}
        />
      ) : (
        <p className="text-xs text-tertiary">Up to {MAX_WORLD_CLOCKS} cities.</p>
      )}
    </div>
  );
};
