import type { Quote } from '@cuewise/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';

export interface QuoteSelectionState {
  selectedQuoteIds: Set<string>;
  hasSelectedFavorites: boolean;
  hasSelectedUnfavorited: boolean;
  hasSelectedHidden: boolean;
  hasSelectedVisible: boolean;
  /** Only your own quotes can be deleted; a default one is hidden instead. */
  deletableIds: string[];
}

export interface QuoteSelectionActions {
  handleSelectQuote: (quoteId: string, selected: boolean) => void;
  handleSelectAll: () => void;
  clearSelection: () => void;
  deselect: (ids: string[]) => void;
}

export interface UseQuoteSelectionOptions {
  quotes: Quote[];
  filteredQuotes: Quote[];
}

export interface UseQuoteSelectionReturn extends QuoteSelectionState, QuoteSelectionActions {}

/**
 * Hook for managing quote selection state and actions.
 * Extracts common selection logic from QuoteManagementPage.
 */
export function useQuoteSelection({
  quotes,
  filteredQuotes,
}: UseQuoteSelectionOptions): UseQuoteSelectionReturn {
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<Set<string>>(new Set());

  // Pruned, not cleared: a bulk favorite rewrites the quote list, and the selection has to
  // survive it so the same quotes can go on to a second action.
  useEffect(() => {
    const shown = new Set(filteredQuotes.map((q) => q.id));
    setSelectedQuoteIds((prev) => {
      const kept = new Set([...prev].filter((id) => shown.has(id)));
      return kept.size === prev.size ? prev : kept;
    });
  }, [filteredQuotes]);

  // Get selected quotes for state calculations
  const selectedQuotes = useMemo(() => {
    return quotes.filter((q) => selectedQuoteIds.has(q.id));
  }, [quotes, selectedQuoteIds]);

  // Calculate selection state flags
  const hasSelectedFavorites = selectedQuotes.some((q) => q.isFavorite);
  const hasSelectedUnfavorited = selectedQuotes.some((q) => !q.isFavorite);
  const hasSelectedHidden = selectedQuotes.some((q) => q.isHidden);
  const hasSelectedVisible = selectedQuotes.some((q) => !q.isHidden);
  const deletableIds = useMemo(
    () => selectedQuotes.filter((q) => q.isCustom).map((q) => q.id),
    [selectedQuotes]
  );

  // Selection handlers
  const handleSelectQuote = useCallback((quoteId: string, selected: boolean) => {
    setSelectedQuoteIds((prev) => {
      const next = new Set(prev);
      if (selected) {
        next.add(quoteId);
      } else {
        next.delete(quoteId);
      }
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    const allIds = new Set(filteredQuotes.map((q) => q.id));
    setSelectedQuoteIds(allIds);
  }, [filteredQuotes]);

  const clearSelection = useCallback(() => {
    setSelectedQuoteIds(new Set());
  }, []);

  const deselect = useCallback((ids: string[]) => {
    setSelectedQuoteIds((prev) => new Set([...prev].filter((id) => !ids.includes(id))));
  }, []);

  return {
    // State
    selectedQuoteIds,
    hasSelectedFavorites,
    hasSelectedUnfavorited,
    hasSelectedHidden,
    hasSelectedVisible,
    deletableIds,
    // Actions
    handleSelectQuote,
    handleSelectAll,
    clearSelection,
    deselect,
  };
}
