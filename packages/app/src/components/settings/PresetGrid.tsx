import type { Settings, TimerMode } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { Check } from 'lucide-react';
import type React from 'react';
import { applyPreset, matchesPreset, TIMER_PRESETS } from './timer-presets';

const MODE_CARDS: readonly { mode: TimerMode; name: string; detail: string }[] = [
  { mode: 'timer', name: 'Plain timer', detail: 'Runs once' },
  { mode: 'stopwatch', name: 'Stopwatch', detail: 'Counts up' },
];

/** Human-readable "work · short · long" summary for a rhythm. */
function rhythm(work: number, short: number, long: number): string {
  return `${work} · ${short} · ${long}`;
}

interface PresetGridProps {
  s: Settings;
  onApply: (patch: Partial<Settings>) => void;
  /** Override the grid layout — e.g. a 2-up grid inside the narrow timer popover. */
  className?: string;
  /** Tighter chips for the compact timer popover. */
  compact?: boolean;
}

/**
 * Recipe cards that apply a full timer rhythm; flips to "Custom" once fine-tuned. The cards after
 * them leave Pomodoro, and return to it when tapped again.
 */
export const PresetGrid: React.FC<PresetGridProps> = ({
  s,
  onApply,
  className,
  compact = false,
}) => {
  const activePreset = TIMER_PRESETS.find((p) => matchesPreset(s, p));
  const isCustom = s.timerMode === 'pomodoro' && !activePreset;

  return (
    <div className={className ?? 'grid grid-cols-1 gap-2.5 sm:grid-cols-3'}>
      {TIMER_PRESETS.map((p) => (
        <PresetCard
          key={p.id}
          name={p.name}
          detail={
            compact
              ? rhythm(p.work, p.short, p.long)
              : `${p.work} min work · ${p.short} min short break · ${p.long} min long break`
          }
          active={activePreset?.id === p.id}
          compact={compact}
          onClick={() => onApply(applyPreset(p))}
        />
      ))}
      {compact && (
        <div
          className={cn(
            cardClass(compact),
            'border-dashed',
            isCustom ? 'border-primary-600 bg-primary-50' : 'border-border opacity-60'
          )}
        >
          <CardText
            name="Custom"
            detail={rhythm(
              s.pomodoroWorkDuration,
              s.pomodoroBreakDuration,
              s.pomodoroLongBreakDuration
            )}
            active={isCustom}
            compact={compact}
          />
        </div>
      )}
      {MODE_CARDS.map(({ mode, name, detail }) => {
        const active = s.timerMode === mode;
        return (
          <PresetCard
            key={mode}
            name={name}
            detail={detail}
            active={active}
            compact={compact}
            onClick={() => onApply({ timerMode: active ? 'pomodoro' : mode })}
          />
        );
      })}
    </div>
  );
};

function cardClass(compact: boolean): string {
  return cn(
    'relative flex flex-col items-start gap-0.5 rounded-lg border text-left transition-colors',
    compact ? 'p-1.5' : 'rounded-xl p-3'
  );
}

interface CardTextProps {
  name: string;
  detail: string;
  active: boolean;
  compact: boolean;
}

const CardText: React.FC<CardTextProps> = ({ name, detail, active, compact }) => (
  <>
    <span
      className={cn(
        'whitespace-nowrap font-semibold text-primary',
        compact ? 'text-xs' : 'text-sm'
      )}
    >
      {name}
    </span>
    <span className={cn('tracking-wide text-tertiary', compact ? 'text-[10px]' : 'text-[11px]')}>
      {detail}
    </span>
    {active && <PresetCheck compact={compact} />}
  </>
);

const PresetCard: React.FC<CardTextProps & { onClick: () => void }> = ({ onClick, ...text }) => (
  <button
    type="button"
    aria-pressed={text.active}
    onClick={onClick}
    className={cn(
      cardClass(text.compact),
      text.active
        ? 'border-primary-600 bg-primary-50'
        : 'border-border bg-surface hover:bg-surface-variant'
    )}
  >
    <CardText {...text} />
  </button>
);

const PresetCheck: React.FC<{ compact: boolean }> = ({ compact }) => (
  <span
    className={cn(
      'absolute flex items-center justify-center rounded-full bg-primary-fill',
      compact ? 'right-1 top-1 h-[14px] w-[14px]' : 'right-2 top-2 h-[18px] w-[18px]'
    )}
  >
    <Check
      className={compact ? 'h-2.5 w-2.5 text-on-primary-fill' : 'h-3 w-3 text-on-primary-fill'}
    />
  </span>
);
