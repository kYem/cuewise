import { cn } from '@cuewise/ui';
import type { LucideIcon } from 'lucide-react';

export interface StatFigure {
  label: string;
  value: string | number;
  icon: LucideIcon;
  detail?: string;
  highlightIcon?: boolean;
  testId?: string;
}

interface StatFiguresProps {
  figures: StatFigure[];
  className?: string;
}

export function StatFigures({ figures, className }: StatFiguresProps) {
  return (
    <dl
      className={cn(
        'grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]',
        className
      )}
    >
      {figures.map(({ label, value, icon: Icon, detail, highlightIcon, testId }) => (
        <div key={label} data-testid={testId} className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs font-medium text-secondary">
            <Icon
              aria-hidden="true"
              className={cn(
                'h-3.5 w-3.5 flex-none',
                highlightIcon ? 'text-orange-500' : 'text-tertiary'
              )}
            />
            {label}
          </dt>
          <dd className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-primary">
            {value}
          </dd>
          {detail ? <dd className="mt-1 text-xs text-tertiary">{detail}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
