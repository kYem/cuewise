import { CATEGORY_COLORS, QUOTE_CATEGORIES, type Quote } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { Check, Edit2, Eye, EyeOff, FolderPlus, Heart, Trash2 } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { useQuoteStore } from '../stores/quote-store';
import { CollectionPicker } from './CollectionPicker';

export interface QuoteRowProps {
  quote: Quote;
  onEdit: (quote: Quote) => void;
  onDelete: (quoteId: string) => void;
  onToggleFavorite: (quoteId: string) => void;
  onToggleHidden: (quoteId: string) => void;
  isSelected?: boolean;
  onSelectChange?: (quoteId: string, selected: boolean) => void;
  selectionActive?: boolean;
}

const REVEAL =
  'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100';

const iconButton =
  'p-1.5 rounded-md text-secondary hover:text-primary hover:bg-surface-variant transition-colors focus-visible:outline-2 focus-visible:outline-primary-500';

function excerpt(text: string): string {
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

interface SelectBoxProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

export const SelectBox: React.FC<SelectBoxProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
  className,
}) => (
  <label className={cn('shrink-0 cursor-pointer', disabled && 'cursor-default', className)}>
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className="peer sr-only"
      aria-label={label}
    />
    <span
      className={cn(
        'flex size-4 items-center justify-center rounded border transition-colors',
        'peer-focus-visible:outline-2 peer-focus-visible:outline-primary-500 peer-disabled:opacity-50',
        checked
          ? 'border-primary-600 bg-primary-600 text-white'
          : 'border-border bg-surface hover:border-primary-400'
      )}
    >
      {checked && <Check className="size-3" strokeWidth={3} />}
    </span>
  </label>
);

export const QuoteRow: React.FC<QuoteRowProps> = ({
  quote,
  onEdit,
  onDelete,
  onToggleFavorite,
  onToggleHidden,
  isSelected = false,
  onSelectChange,
  selectionActive = false,
}) => {
  const collections = useQuoteStore((state) => state.collections);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const collectionCount = quote.collectionIds?.length ?? 0;
  const collectionLabel =
    collectionCount > 0
      ? `In ${collectionCount} collection${collectionCount > 1 ? 's' : ''}`
      : 'Add to collection';

  return (
    <li
      className={cn(
        'group relative flex items-start gap-3 px-4 py-3 transition-colors',
        'hover:bg-surface-variant focus-within:bg-surface-variant',
        isSelected && 'bg-surface-variant'
      )}
    >
      {onSelectChange && (
        <SelectBox
          checked={isSelected}
          onChange={() => onSelectChange(quote.id, !isSelected)}
          label={`Select “${excerpt(quote.text)}”`}
          className={cn('mt-1', !selectionActive && !isSelected && REVEAL)}
        />
      )}

      <blockquote className={cn('min-w-0 flex-1', quote.isHidden && 'opacity-60')}>
        <p className="font-display text-base text-primary leading-snug text-pretty line-clamp-2">
          “{quote.text}”
        </p>
        <footer className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-secondary">
          <cite className="not-italic font-medium">{quote.author}</cite>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: CATEGORY_COLORS[quote.category] }}
              aria-hidden="true"
            />
            {QUOTE_CATEGORIES[quote.category]}
          </span>
          {quote.isCustom && (
            <>
              <span aria-hidden="true">·</span>
              <span>Mine</span>
            </>
          )}
          {quote.isHidden && (
            <>
              <span aria-hidden="true">·</span>
              <span>Hidden</span>
            </>
          )}
        </footer>
      </blockquote>

      <div className="flex shrink-0 items-center gap-0.5">
        <div className={cn('flex items-center gap-0.5', REVEAL)}>
          <button
            type="button"
            onClick={() => onToggleHidden(quote.id)}
            className={iconButton}
            aria-label={quote.isHidden ? 'Show on new tab' : 'Hide from new tab'}
            title={quote.isHidden ? 'Show on new tab' : 'Hide from new tab'}
          >
            {quote.isHidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>

          {collections.length > 0 && (
            <CollectionPicker
              quote={quote}
              trigger={
                <button
                  type="button"
                  className={cn(iconButton, collectionCount > 0 && 'text-primary-600')}
                  aria-label={collectionLabel}
                  title={collectionLabel}
                >
                  <FolderPlus className="size-4" />
                </button>
              }
            />
          )}

          {quote.isCustom && (
            <button
              type="button"
              onClick={() => onEdit(quote)}
              className={iconButton}
              aria-label="Edit quote"
              title="Edit quote"
            >
              <Edit2 className="size-4" />
            </button>
          )}

          {quote.isCustom &&
            (showDeleteConfirm ? (
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(quote.id);
                    setShowDeleteConfirm(false);
                  }}
                  className="rounded-md bg-error px-2 py-1 text-xs font-medium text-white"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="rounded-md px-2 py-1 text-xs text-secondary hover:bg-surface-variant"
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className={cn(iconButton, 'hover:text-error')}
                aria-label="Delete quote"
                title="Delete quote"
              >
                <Trash2 className="size-4" />
              </button>
            ))}
        </div>

        <button
          type="button"
          onClick={() => onToggleFavorite(quote.id)}
          className={cn(iconButton, quote.isFavorite ? 'text-primary-600' : REVEAL)}
          aria-label={quote.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-pressed={quote.isFavorite}
          title={quote.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart className={cn('size-4', quote.isFavorite && 'fill-current')} />
        </button>
      </div>
    </li>
  );
};
