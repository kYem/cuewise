import type { CornerPosition } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { PanelLeft, PanelRight } from 'lucide-react';
import type React from 'react';

const CORNERS: { value: CornerPosition; label: string; Icon: typeof PanelLeft }[] = [
  { value: 'left', label: 'Left', Icon: PanelLeft },
  { value: 'right', label: 'Right', Icon: PanelRight },
];

interface CornerToggleProps {
  label: string;
  value: CornerPosition;
  onChange: (value: CornerPosition) => void;
}

export const CornerToggle: React.FC<CornerToggleProps> = ({ label, value, onChange }) => (
  <fieldset
    aria-label={label}
    className="m-0 flex min-w-0 flex-shrink-0 rounded-full border-0 bg-surface-variant p-0.5"
  >
    {CORNERS.map(({ value: corner, label: name, Icon }) => {
      const active = value === corner;
      return (
        <button
          key={corner}
          type="button"
          aria-label={name}
          title={`Top ${corner}`}
          aria-pressed={active}
          onClick={() => onChange(corner)}
          className={cn(
            'grid h-6 w-6 place-items-center rounded-full transition-colors',
            active ? 'bg-surface text-primary shadow-sm' : 'text-tertiary hover:text-primary'
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      );
    })}
  </fieldset>
);
