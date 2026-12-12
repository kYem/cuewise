import {
  CONCEPT_GRADES,
  CONCEPT_INTERVAL_MAX,
  type ConceptCard,
  type ConceptGrade,
  conceptIntervalLabel,
  deriveQuickLinkTitle,
  projectConceptInterval,
} from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { BookOpen, Brain, ChevronDown } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { isShortcutKeyEvent, isSpaceShortcutEvent } from '../utils/keyboard-shortcut';
import { ConceptToolbar } from './ConceptToolbar';

const GRADE_ACCENT: Record<ConceptGrade, string> = {
  again: 'border-error/60 bg-error/15 hover:bg-error/30',
  good: 'border-success/60 bg-success/15 hover:bg-success/30',
  easy: 'border-primary-600/60 bg-primary-600/15 hover:bg-primary-600/30',
};

// Derived, so a fourth grade gets a key rather than becoming silently unreachable.
const GRADE_KEYS = CONCEPT_GRADES.map((_, index) => String(index + 1));

interface ConceptCardDisplayProps {
  card: ConceptCard;
  activeRecall: boolean;
  onGrade: (grade: ConceptGrade) => void;
  onPrev: () => void;
  onNext: () => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  /** Cards due now, shown beside the topic when there's no queue label. */
  dueCount: number;
  onAdd?: () => void;
  queueLabel?: string;
  /** Space once the answer is up: leave the card for the quote rotation, ungraded. */
  onSkipToQuote: () => void;
}

export const ConceptCardDisplay: React.FC<ConceptCardDisplayProps> = ({
  card,
  activeRecall,
  onGrade,
  onPrev,
  onNext,
  isFavorite,
  onToggleFavorite,
  dueCount,
  onAdd,
  queueLabel,
  onSkipToQuote,
}) => {
  // Active recall hides the definition until "Reveal"; passive mode shows it
  // upfront. The parent keys this component by card id, so state resets per card.
  const [revealed, setRevealed] = useState(!activeRecall);
  const answerRef = useRef<HTMLElement>(null);
  const focusAnswer = useRef(false);

  const topic = card.tags?.[0];
  const sourceLabel =
    card.source ?? (card.sourceUrl ? deriveQuickLinkTitle(card.sourceUrl) : undefined);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!isSpaceShortcutEvent(e)) {
        return;
      }
      e.preventDefault();
      if (revealed) {
        onSkipToQuote();
        return;
      }
      setRevealed(true);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [revealed, onSkipToQuote]);

  // Anki-style 1/2/3 grading, live only once the answer is revealed.
  useEffect(() => {
    if (!revealed) {
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      const index = GRADE_KEYS.indexOf(e.key);
      if (index === -1 || !isShortcutKeyEvent(e)) {
        return;
      }
      e.preventDefault();
      onGrade(CONCEPT_GRADES[index].id);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [revealed, onGrade]);

  useEffect(() => {
    if (revealed && focusAnswer.current) {
      focusAnswer.current = false;
      answerRef.current?.focus();
    }
  }, [revealed]);

  // The reveal button unmounts on reveal; a keyboard user would otherwise drop to the page top.
  const revealFromButton = () => {
    focusAnswer.current = document.activeElement instanceof HTMLButtonElement;
    setRevealed(true);
  };

  const meta = queueLabel ?? (dueCount > 0 ? `${dueCount} due` : undefined);
  const extraTags = card.tags?.slice(1) ?? [];

  return (
    <div className="photo-text w-full max-w-2xl mx-auto text-center text-primary">
      <div className="mx-auto mb-3 flex w-fit items-center justify-center gap-3 rounded-full px-3 py-1 photo-chip">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-primary">
          <Brain className="h-3.5 w-3.5" /> Recall
        </span>
        {topic && (
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-photo-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary-fill" />
            {topic}
          </span>
        )}
        {meta && <span className="text-[13px] text-photo-secondary">· {meta}</span>}
      </div>

      <h2 className="font-display font-medium tracking-tight text-[clamp(28px,4vw,46px)] leading-tight m-0">
        {card.term}
      </h2>

      {revealed ? (
        <section
          ref={answerRef}
          tabIndex={-1}
          aria-label="Answer"
          className="animate-in fade-in-0 slide-in-from-bottom-2 mx-auto mt-3 max-w-[640px] rounded-2xl border border-border bg-surface-elevated/70 px-6 py-4 shadow-xl backdrop-blur-md duration-300 outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <p className="mx-auto max-w-[50ch] font-display text-[clamp(17px,1.9vw,21px)] font-medium leading-snug text-primary">
            {card.definition}
          </p>

          <div className="mt-4 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
            <span className="text-[13px] text-secondary">How well did you recall it?</span>
            <div className="flex w-full gap-2 sm:w-auto">
              {CONCEPT_GRADES.map((grade, i) => {
                // Cap the preview at the same ceiling reviewConceptCard applies.
                const nextInterval = Math.min(
                  projectConceptInterval(card.schedule, grade.id),
                  CONCEPT_INTERVAL_MAX
                );
                return (
                  <button
                    key={grade.id}
                    type="button"
                    title={`${grade.hint} (press ${i + 1})`}
                    onClick={() => onGrade(grade.id)}
                    className={cn(
                      'inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full border px-4 backdrop-blur-sm transition-colors sm:flex-none',
                      GRADE_ACCENT[grade.id]
                    )}
                  >
                    <span className="text-sm font-semibold text-primary">{grade.label}</span>
                    <span className="text-xs tabular-nums text-secondary">
                      {conceptIntervalLabel(nextInterval)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {card.details && (
            <details className="group mx-auto mt-4 max-w-[52ch] border-t border-border pt-3">
              <summary className="flex cursor-pointer list-none items-center justify-center gap-1 text-xs font-semibold text-secondary hover:text-primary [&::-webkit-details-marker]:hidden">
                How it works
                <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="mt-2 mb-0 text-sm leading-relaxed text-secondary">{card.details}</p>
            </details>
          )}

          {(extraTags.length > 0 || sourceLabel) && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {extraTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border bg-surface-variant px-2.5 py-0.5 text-[11px] font-semibold text-secondary"
                >
                  {tag}
                </span>
              ))}
              {sourceLabel && card.sourceUrl && (
                <a
                  href={card.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1 inline-flex items-center gap-1.5 text-xs text-secondary underline-offset-2 hover:text-primary hover:underline"
                >
                  <BookOpen className="h-3 w-3" /> {sourceLabel}
                </a>
              )}
              {sourceLabel && !card.sourceUrl && (
                <span className="ml-1 inline-flex items-center gap-1.5 text-xs text-secondary">
                  <BookOpen className="h-3 w-3" /> {sourceLabel}
                </span>
              )}
            </div>
          )}
        </section>
      ) : (
        <p className="mt-3 mb-0 text-[clamp(14px,1.4vw,16px)] text-photo-secondary">
          Bring it to mind, then reveal
        </p>
      )}

      <ConceptToolbar
        revealed={revealed}
        onReveal={revealFromButton}
        onPrev={onPrev}
        onNext={onNext}
        isFavorite={isFavorite}
        onToggleFavorite={onToggleFavorite}
        onAdd={onAdd}
      />
    </div>
  );
};
