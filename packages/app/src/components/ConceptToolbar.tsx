import { cn } from '@cuewise/ui';
import { ChevronLeft, ChevronRight, Heart, type LucideIcon, Plus } from 'lucide-react';
import type React from 'react';
import { releaseFocusOnPointer } from '../utils/keyboard-shortcut';

interface DockBtnProps {
  icon: LucideIcon;
  title: string;
  onClick: () => void;
  active?: boolean;
}

const DockBtn: React.FC<DockBtnProps> = ({ icon: Icon, title, onClick, active }) => (
  <button
    type="button"
    onClick={releaseFocusOnPointer(onClick)}
    title={title}
    aria-label={title}
    aria-pressed={active}
    className={cn(
      'inline-flex h-10 w-10 flex-none items-center justify-center rounded-full transition-colors',
      active
        ? 'bg-error/90 text-white'
        : 'text-white/85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] hover:bg-white/15 hover:text-white focus-visible:bg-white/15'
    )}
  >
    <Icon className="h-[18px] w-[18px]" />
  </button>
);

interface ConceptToolbarProps {
  revealed: boolean;
  onReveal: () => void;
  onPrev: () => void;
  onNext: () => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onAdd?: () => void;
}

/** Reveal is the one labelled action; once revealed, grading takes over and the dock keeps only browse and card actions. */
export const ConceptToolbar: React.FC<ConceptToolbarProps> = ({
  revealed,
  onReveal,
  onPrev,
  onNext,
  isFavorite,
  onToggleFavorite,
  onAdd,
}) => (
  <div className="mt-6 flex items-center justify-center gap-2">
    <DockBtn icon={ChevronLeft} title="Previous" onClick={onPrev} />
    {!revealed && (
      <button
        type="button"
        onClick={releaseFocusOnPointer(onReveal)}
        title="Reveal answer (Space)"
        className="mx-2 inline-flex h-11 flex-none items-center gap-2.5 rounded-full border border-white/40 bg-white/15 pl-5 pr-2 text-[15px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/25"
      >
        Reveal answer
        <kbd className="rounded-full bg-black/25 px-2.5 py-1 font-sans text-[11px] font-medium text-white/85">
          Space
        </kbd>
      </button>
    )}
    <DockBtn icon={ChevronRight} title="Next" onClick={onNext} />
    <span className="mx-2 h-5 w-px flex-none bg-white/25" />
    <DockBtn
      icon={Heart}
      title={isFavorite ? 'Unfavorite' : 'Favorite'}
      onClick={onToggleFavorite}
      active={isFavorite}
    />
    {onAdd && <DockBtn icon={Plus} title="Add concept" onClick={onAdd} />}
  </div>
);
