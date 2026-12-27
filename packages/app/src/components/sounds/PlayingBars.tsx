import { cn } from '@cuewise/ui';

interface PlayingBarsProps {
  className?: string;
}

export function PlayingBars({ className }: PlayingBarsProps) {
  return (
    <span
      aria-hidden="true"
      data-testid="playing-bars"
      className={cn('flex h-4 items-center gap-[3px]', className)}
    >
      <span className="h-[62%] w-[3px] animate-playing-bar rounded-full bg-current forced-colors:bg-[CanvasText]" />
      <span className="h-full w-[3px] animate-playing-bar rounded-full bg-current forced-colors:bg-[CanvasText] [animation-delay:-0.8s]" />
      <span className="h-[62%] w-[3px] animate-playing-bar rounded-full bg-current forced-colors:bg-[CanvasText] [animation-delay:-1.6s]" />
    </span>
  );
}
