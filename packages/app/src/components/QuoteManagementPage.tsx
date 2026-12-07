import {
  CATEGORY_COLORS,
  logger,
  matchesSearchQuery,
  QUOTE_CATEGORIES,
  type Quote,
  type QuoteCategory,
} from '@cuewise/shared';
import { cn, Select } from '@cuewise/ui';
import { FolderOpen, Plus, Search } from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuoteSelection } from '../hooks/useQuoteSelection';
import { useQuoteStore } from '../stores/quote-store';
import { AddQuoteForm } from './AddQuoteForm';
import { BulkActionsToolbar } from './BulkActionsToolbar';
import { CollectionList } from './CollectionList';
import { ConfirmationDialog } from './ConfirmationDialog';
import { CSVImportModal } from './CSVImportModal';
import { EditQuoteModal } from './EditQuoteModal';
import { ErrorFallback } from './ErrorFallback';
import { PageHeader } from './PageHeader';

import { QuoteRestorationMenu } from './QuoteRestorationMenu';
import { QuoteRow, SelectBox } from './QuoteRow';

type FilterType = 'all' | 'favorites' | 'mine' | 'hidden';

const FILTERS: ReadonlyArray<{ type: FilterType; label: string; matches: (q: Quote) => boolean }> =
  [
    { type: 'all', label: 'All', matches: (q) => !q.isHidden },
    { type: 'favorites', label: 'Favorites', matches: (q) => q.isFavorite && !q.isHidden },
    { type: 'mine', label: 'Mine', matches: (q) => q.isCustom && !q.isHidden },
    { type: 'hidden', label: 'Hidden', matches: (q) => q.isHidden },
  ];
type TabType = 'quotes' | 'collections';

export const QuoteManagementPage: React.FC = () => {
  const {
    quotes,
    collections,
    activeCollectionIds,
    setActiveCollectionIds,
    addQuotesToCollection,
    isLoading,
    error,
    initialize,
    toggleFavorite,
    hideQuote,
    unhideQuote,
    editQuote,
    deleteQuote,
    bulkDelete,
    bulkToggleFavorite,
    bulkToggleHidden,
    restoreMissingQuotes,
    resetAllQuotes,
    getMissingSeedQuoteCount,
  } = useQuoteStore();

  const [activeTab, setActiveTab] = useState<TabType>('quotes');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [selectedCategory, setSelectedCategory] = useState<QuoteCategory | 'all'>('all');
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showCSVImport, setShowCSVImport] = useState(false);

  // Confirmation dialogs
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);
  const [isBulkLoading, setIsBulkLoading] = useState(false);

  const collectionQuotes = useMemo(
    () =>
      activeCollectionIds.length > 0
        ? quotes.filter((q) => q.collectionIds?.some((id) => activeCollectionIds.includes(id)))
        : quotes,
    [quotes, activeCollectionIds]
  );

  const filteredQuotes = useMemo(() => {
    const matches = FILTERS.find((f) => f.type === filterType)?.matches ?? FILTERS[0].matches;
    let result = collectionQuotes.filter(matches);

    // Apply category filter
    if (selectedCategory !== 'all') {
      result = result.filter((q) => q.category === selectedCategory);
    }

    // Apply search query
    if (searchQuery.trim()) {
      result = result.filter((q) =>
        matchesSearchQuery([q.text, q.author, q.source, q.notes], searchQuery)
      );
    }

    // Sort: favorites first, then by view count, then by custom
    result.sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) {
        return a.isFavorite ? -1 : 1;
      }
      if (a.viewCount !== b.viewCount) {
        return b.viewCount - a.viewCount;
      }
      if (a.isCustom !== b.isCustom) {
        return a.isCustom ? -1 : 1;
      }
      return 0;
    });

    return result;
  }, [collectionQuotes, searchQuery, filterType, selectedCategory]);

  // Selection state and handlers
  const {
    selectedQuoteIds,
    hasSelectedFavorites,
    hasSelectedUnfavorited,
    hasSelectedHidden,
    hasSelectedVisible,
    handleSelectQuote,
    handleSelectAll,
    clearSelection,
  } = useQuoteSelection({ quotes, filteredQuotes });

  // Gated on "we have tried", not on the result: a failed initialize leaves quotes empty, and
  // gating on emptiness re-fires this effect — and its error toast — forever.
  const initializeAttempted = useRef(false);
  useEffect(() => {
    if (initializeAttempted.current) {
      return;
    }
    initializeAttempted.current = true;
    if (quotes.length > 0) {
      return;
    }
    initialize();
  }, [quotes.length, initialize]);

  // Get missing seed quote count
  const missingSeedQuoteCount = getMissingSeedQuoteCount();

  // Bulk action handlers
  const handleBulkDelete = async () => {
    setIsBulkLoading(true);
    try {
      // Both gated on the write: a vanished dialog is the loudest signal in the frame, and a
      // cleared selection leaves the user re-picking every quote to retry.
      if (await bulkDelete(Array.from(selectedQuoteIds))) {
        clearSelection();
        setShowBulkDeleteConfirm(false);
      }
    } catch (err) {
      logger.error('Bulk delete operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleBulkFavorite = async () => {
    setIsBulkLoading(true);
    try {
      await bulkToggleFavorite(Array.from(selectedQuoteIds), true);
    } catch (err) {
      logger.error('Bulk favorite operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleBulkUnfavorite = async () => {
    setIsBulkLoading(true);
    try {
      await bulkToggleFavorite(Array.from(selectedQuoteIds), false);
    } catch (err) {
      logger.error('Bulk unfavorite operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleBulkHide = async () => {
    setIsBulkLoading(true);
    try {
      if (await bulkToggleHidden(Array.from(selectedQuoteIds), true)) {
        clearSelection();
      }
    } catch (err) {
      logger.error('Bulk hide operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleBulkUnhide = async () => {
    setIsBulkLoading(true);
    try {
      await bulkToggleHidden(Array.from(selectedQuoteIds), false);
    } catch (err) {
      logger.error('Bulk unhide operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  // Restoration handlers
  const handleRestoreMissing = async () => {
    setIsBulkLoading(true);
    try {
      await restoreMissingQuotes();
    } catch (err) {
      logger.error('Restore missing quotes operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleResetAll = async () => {
    setIsBulkLoading(true);
    try {
      await resetAllQuotes();
      clearSelection();
      setShowResetAllConfirm(false);
    } catch (err) {
      // Left open: a vanished dialog reads as a completed reset, and the store already toasted.
      logger.error('Reset all quotes operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleBulkAddToCollection = async (collectionId: string) => {
    setIsBulkLoading(true);
    try {
      // Kept like every bulk action except delete and hide: the quotes stay on screen, and
      // adding the same selection to a second collection is the normal next move.
      await addQuotesToCollection(Array.from(selectedQuoteIds), collectionId);
    } catch (err) {
      logger.error('Bulk add to collection operation failed', err);
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleToggleFavorite = async (quoteId: string) => {
    await toggleFavorite(quoteId);
  };

  const handleToggleHidden = async (quoteId: string) => {
    const quote = quotes.find((q) => q.id === quoteId);
    if (quote?.isHidden) {
      await unhideQuote(quoteId);
    } else {
      await hideQuote(quoteId);
    }
  };

  const handleDelete = async (quoteId: string) => {
    await deleteQuote(quoteId);
  };

  const handleEdit = (quote: Quote) => {
    setEditingQuote(quote);
  };

  const handleSaveEdit = async (
    quoteId: string,
    updates: {
      text?: string;
      author?: string;
      category?: QuoteCategory;
      source?: string;
      notes?: string;
    }
  ) => editQuote(quoteId, updates);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-8">
        <ErrorFallback error={error} title="Failed to load quotes" onRetry={initialize} />
      </div>
    );
  }

  const activeCollectionNames = activeCollectionIds
    .map((id) => collections.find((c) => c.id === id)?.name)
    .filter(Boolean)
    .join(', ');

  const allSelected = filteredQuotes.length > 0 && selectedQuoteIds.size === filteredQuotes.length;
  const tabs: ReadonlyArray<{ id: TabType; label: string; count: number }> = [
    { id: 'quotes', label: 'Quotes', count: quotes.length },
    { id: 'collections', label: 'Collections', count: collections.length },
  ];

  return (
    <div className="min-h-screen bg-background">
      <PageHeader currentPage="quotes" title="Quotes" />

      <div className="mx-auto max-w-5xl px-4 pt-4 pb-16 sm:px-6">
        <div
          role="tablist"
          aria-label="Quotes and collections"
          className="mb-4 inline-flex rounded-lg border border-border bg-surface p-1 backdrop-blur-md"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                activeTab === tab.id
                  ? 'bg-surface-variant text-primary'
                  : 'text-secondary hover:text-primary'
              )}
            >
              {tab.label}
              <span className="text-xs tabular-nums text-secondary">{tab.count}</span>
            </button>
          ))}
        </div>

        {activeTab === 'collections' && <CollectionList />}

        {activeTab === 'quotes' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 basis-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-secondary"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search text, author, source or notes"
                  aria-label="Search quotes"
                  className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-primary placeholder:text-secondary backdrop-blur-md transition-colors focus:border-primary-500 focus:outline-none"
                />
              </div>
              <Select
                value={selectedCategory}
                onChange={(value) => setSelectedCategory(value as QuoteCategory | 'all')}
                options={[
                  { value: 'all', label: 'All categories' },
                  ...Object.entries(QUOTE_CATEGORIES).map(([key, label]) => ({
                    value: key,
                    label: label,
                    color: CATEGORY_COLORS[key as QuoteCategory],
                  })),
                ]}
                aria-label="Filter by category"
              />
              <QuoteRestorationMenu
                missingSeedQuoteCount={missingSeedQuoteCount}
                onRestoreMissing={handleRestoreMissing}
                onResetAll={() => setShowResetAllConfirm(true)}
                onImportCSV={() => setShowCSVImport(true)}
                isLoading={isBulkLoading}
              />
              <button
                type="button"
                onClick={() => setShowAddForm(!showAddForm)}
                aria-expanded={showAddForm}
                className="flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white transition-colors hover:bg-primary-700"
              >
                <Plus className="size-4" />
                Add quote
              </button>
            </div>

            <div className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {FILTERS.map((filter) => (
                <button
                  key={filter.type}
                  type="button"
                  aria-pressed={filterType === filter.type}
                  onClick={() => setFilterType(filter.type)}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors',
                    filterType === filter.type
                      ? 'bg-surface-variant font-medium text-primary'
                      : 'text-secondary hover:text-primary'
                  )}
                >
                  {filter.label}
                  <span className="text-xs tabular-nums text-secondary">
                    {collectionQuotes.filter(filter.matches).length}
                  </span>
                </button>
              ))}
            </div>

            {activeCollectionIds.length > 0 && (
              <div className="mt-3 flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-sm backdrop-blur-md">
                <span className="flex items-center gap-2 text-secondary">
                  <FolderOpen className="size-4" />
                  Filtering by collection{activeCollectionIds.length > 1 ? 's' : ''}:{' '}
                  <strong className="text-primary">{activeCollectionNames}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveCollectionIds([])}
                  className="font-medium text-primary-600 hover:text-primary"
                >
                  Clear filter
                </button>
              </div>
            )}

            {showAddForm && (
              <div className="mt-4 rounded-xl border border-border bg-surface-elevated p-6 backdrop-blur-md">
                <AddQuoteForm
                  onSuccess={() => setShowAddForm(false)}
                  onCancel={() => setShowAddForm(false)}
                />
              </div>
            )}

            <section
              aria-label="Quotes"
              className="mt-4 overflow-hidden rounded-xl border border-border bg-surface-elevated backdrop-blur-md"
            >
              <div className="flex items-center gap-3 border-b border-divider px-4 py-2 text-xs text-secondary">
                <SelectBox
                  checked={allSelected}
                  disabled={filteredQuotes.length === 0}
                  onChange={() => (allSelected ? clearSelection() : handleSelectAll())}
                  label="Select all shown quotes"
                />
                <span className="tabular-nums">
                  {filteredQuotes.length} {filteredQuotes.length === 1 ? 'quote' : 'quotes'}
                </span>
                <span className="ml-auto">Favorites first</span>
              </div>

              {filteredQuotes.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <p className="text-primary">No quotes match</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterType('all');
                      setSelectedCategory('all');
                    }}
                    className="mt-2 text-sm font-medium text-primary-600 hover:text-primary"
                  >
                    Clear search and filters
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-divider">
                  {filteredQuotes.map((quote) => (
                    <QuoteRow
                      key={quote.id}
                      quote={quote}
                      onEdit={handleEdit}
                      onDelete={handleDelete}
                      onToggleFavorite={handleToggleFavorite}
                      onToggleHidden={handleToggleHidden}
                      isSelected={selectedQuoteIds.has(quote.id)}
                      onSelectChange={handleSelectQuote}
                      selectionActive={selectedQuoteIds.size > 0}
                    />
                  ))}
                </ul>
              )}
            </section>

            <BulkActionsToolbar
              selectedCount={selectedQuoteIds.size}
              totalCount={filteredQuotes.length}
              onSelectAll={handleSelectAll}
              onClearSelection={clearSelection}
              onBulkFavorite={handleBulkFavorite}
              onBulkUnfavorite={handleBulkUnfavorite}
              onBulkHide={handleBulkHide}
              onBulkUnhide={handleBulkUnhide}
              onBulkDelete={() => setShowBulkDeleteConfirm(true)}
              onBulkAddToCollection={handleBulkAddToCollection}
              collections={collections}
              hasSelectedFavorites={hasSelectedFavorites}
              hasSelectedUnfavorited={hasSelectedUnfavorited}
              hasSelectedHidden={hasSelectedHidden}
              hasSelectedVisible={hasSelectedVisible}
              isLoading={isBulkLoading}
            />
          </>
        )}
      </div>

      {editingQuote && (
        <EditQuoteModal
          quote={editingQuote}
          onClose={() => setEditingQuote(null)}
          onSave={handleSaveEdit}
        />
      )}

      <ConfirmationDialog
        isOpen={showBulkDeleteConfirm}
        onClose={() => setShowBulkDeleteConfirm(false)}
        onConfirm={handleBulkDelete}
        title="Delete quotes"
        message={`Delete ${selectedQuoteIds.size} ${selectedQuoteIds.size === 1 ? 'quote' : 'quotes'}? This can't be undone.`}
        confirmText="Delete"
        variant="danger"
        isLoading={isBulkLoading}
      />

      <ConfirmationDialog
        isOpen={showResetAllConfirm}
        onClose={() => setShowResetAllConfirm(false)}
        onConfirm={handleResetAll}
        title="Reset all quotes"
        message="This deletes every quote, including your own, and restores the defaults."
        confirmText="Reset all"
        variant="danger"
        isLoading={isBulkLoading}
      />

      {showCSVImport && <CSVImportModal onClose={() => setShowCSVImport(false)} />}
    </div>
  );
};
