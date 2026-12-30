import { type NumericPomodoroKey, POMODORO_DURATION_BOUNDS, type Settings } from '@cuewise/shared';
import { cn, Popover, PopoverAnchor, PopoverContent } from '@cuewise/ui';
import { Bed, Coffee, type LucideIcon, Repeat, Timer } from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';
import type { ChromeVariant } from '../utils/chrome-variant';
import { PresetGrid } from './settings/PresetGrid';
import { Stepper } from './settings/SettingControls';
import { pomodoroWorkStep, usesDuration } from './settings/timer-presets';

type FieldKey = 'work' | 'break' | 'long' | 'interval';

interface RhythmField {
  key: FieldKey;
  title: string;
  label: string;
  icon: LucideIcon;
  /** The Settings key this field edits — also its POMODORO_DURATION_BOUNDS key. */
  setting: NumericPomodoroKey;
  /** Static stepper increment; omitted for 'work', whose step is computed by pomodoroWorkStep(). */
  step?: number;
  unit: string;
  /** Compact glance suffix on the trigger row ("25m" vs "4"). */
  suffix: string;
}

const FIELDS: readonly RhythmField[] = [
  {
    key: 'work',
    title: 'Focus duration',
    label: 'Focus',
    icon: Timer,
    setting: 'pomodoroWorkDuration',
    unit: 'min',
    suffix: 'm',
  },
  {
    key: 'break',
    title: 'Break length',
    label: 'Break',
    icon: Coffee,
    setting: 'pomodoroBreakDuration',
    step: 1,
    unit: 'min',
    suffix: 'm',
  },
  {
    key: 'long',
    title: 'Long break length',
    label: 'Long break',
    icon: Bed,
    setting: 'pomodoroLongBreakDuration',
    step: 5,
    unit: 'min',
    suffix: 'm',
  },
  {
    key: 'interval',
    title: 'Long break interval',
    label: 'Interval',
    icon: Repeat,
    setting: 'pomodoroLongBreakInterval',
    step: 1,
    unit: '',
    suffix: '',
  },
];

interface PomodoroMiniSettingsProps {
  settings: Settings;
  onApply: (patch: Partial<Settings>) => void | Promise<void>;
  variant?: ChromeVariant;
}

const ROW_CHROME = {
  overlay: { row: 'text-white/60', hover: 'hover:text-white/90' },
  surface: { row: 'text-secondary', hover: 'hover:text-text-primary' },
} as const;

/** Tap any timer value to open a shared popover with rhythm presets + per-field steppers. */
export const PomodoroMiniSettings: React.FC<PomodoroMiniSettingsProps> = ({
  settings,
  onApply,
  variant = 'overlay',
}) => {
  const chrome = ROW_CHROME[variant];
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState<FieldKey | 'mode' | null>(null);
  const mode = settings.timerMode;
  const anchorRef = useRef<HTMLDivElement>(null);

  const openField = (key: FieldKey | 'mode') => {
    setFocused(key);
    setOpen(true);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div
          ref={anchorRef}
          className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs ${chrome.row}`}
          data-testid="pomodoro-rhythm-row"
        >
          {FIELDS.filter((f) => usesDuration(mode, f.setting)).map((f) => {
            const Icon = f.icon;
            const value = settings[f.setting];
            return (
              <button
                key={f.key}
                type="button"
                title={f.title}
                aria-label={f.title}
                aria-haspopup="dialog"
                aria-expanded={open && focused === f.key}
                onClick={() => openField(f.key)}
                className={`inline-flex items-center gap-1.5 transition-colors ${chrome.hover}`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="font-semibold underline decoration-dotted underline-offset-2">
                  {value}
                  {f.suffix}
                </span>
              </button>
            );
          })}
          {mode !== 'pomodoro' && (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open && focused === 'mode'}
              onClick={() => openField('mode')}
              className={`inline-flex items-center gap-1.5 transition-colors ${chrome.hover}`}
            >
              {mode === 'stopwatch' && <Timer className="h-3.5 w-3.5" />}
              <span className="font-semibold underline decoration-dotted underline-offset-2">
                {mode === 'stopwatch' ? 'Stopwatch' : 'No breaks'}
              </span>
            </button>
          )}
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="center"
        className="w-[264px] space-y-2.5 border-border bg-surface-elevated p-2.5 shadow-2xl backdrop-blur-xl"
        onInteractOutside={(event) => {
          // Radix dismisses on BOTH pointer-down-outside and focus-outside, and
          // tapping another value button (in the anchor row) fires both. Guard the
          // whole interaction so switching fields keeps the popover open (guarding
          // only pointer-down leaves the focus path to still close→reopen it).
          const target = event.detail.originalEvent.target;
          if (target instanceof Node && anchorRef.current?.contains(target)) {
            event.preventDefault();
          }
        }}
      >
        <PresetGrid s={settings} onApply={onApply} className="grid grid-cols-2 gap-1.5" compact />
        <div className="space-y-0.5">
          {FIELDS.map((f) => {
            const Icon = f.icon;
            const value = settings[f.setting];
            const used = usesDuration(mode, f.setting);
            const step = f.key === 'work' ? pomodoroWorkStep(value) : (f.step ?? 1);
            return (
              <div
                key={f.key}
                inert={!used}
                className={cn(
                  'flex items-center justify-between rounded-md px-1 py-0.5',
                  used ? focused === f.key && 'bg-primary-50' : 'opacity-35'
                )}
              >
                <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                  <Icon className="h-3.5 w-3.5" />
                  {f.label}
                </span>
                <Stepper
                  label={f.title}
                  value={value}
                  min={POMODORO_DURATION_BOUNDS[f.setting].min}
                  max={POMODORO_DURATION_BOUNDS[f.setting].max}
                  step={step}
                  unit={f.unit}
                  compact
                  onChange={(next) => onApply({ [f.setting]: next })}
                />
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
};
