import {
  ALL_QUOTE_CATEGORIES,
  QUOTE_CATEGORIES,
  type Quote,
  type QuoteCollection,
  quoteCount,
} from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { ArrowLeft, Copy, Edit2, ListPlus, Plus, Trash2 } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { useUndoableQuoteDelete } from '../hooks/useUndoableQuoteDelete';
import { useQuoteStore } from '../stores/quote-store';
import { useToastStore } from '../stores/toast-store';
import { AddQuotesToCollectionModal } from './AddQuotesToCollectionModal';
import { CollectionForm } from './CollectionForm';
import { ConfirmationDialog } from './ConfirmationDialog';
import { EditQuoteModal } from './EditQuoteModal';
import { iconButton, QuoteRow, REVEAL } from './QuoteRow';

export const CollectionList: React.FC = () => {
  const {
    collections,
    quotes,
    deleteCollection,
    toggleFavorite,
    hideQuote,
    unhideQuote,
    bulkDelete,
    editQuote,
  } = useQuoteStore();
  const { pendingIds, remove: removeWithUndo } = useUndoableQuoteDelete(bulkDelete);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingCollection, setEditingCollection] = useState<QuoteCollection | null>(null);
  const [deletingCollection, setDeletingCollection] = useState<QuoteCollection | null>(null);
  const [addingToCollection, setAddingToCollection] = useState<QuoteCollection | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleToggleHidden = async (quoteId: string) => {
    const quote = quotes.find((q) => q.id === quoteId);
    if (quote) {
      if (quote.isHidden) {
        await unhideQuote(quoteId);
      } else {
        await hideQuote(quoteId);
      }
    }
  };

  const getQuoteCount = (collectionId: string) => {
    return quotes.filter((q) => !pendingIds.has(q.id) && q.collectionIds?.includes(collectionId))
      .length;
  };

  const getQuotesInCollection = (collectionId: string) => {
    return quotes.filter((q) => !pendingIds.has(q.id) && q.collectionIds?.includes(collectionId));
  };

  const selectedCollection = selectedCollectionId
    ? collections.find((c) => c.id === selectedCollectionId)
    : null;

  const handleDelete = async () => {
    if (!deletingCollection) {
      return;
    }

    setIsDeleting(true);
    try {
      // A failed delete must keep the dialog: closing it reads as a completed delete.
      if (await deleteCollection(deletingCollection.id)) {
        setDeletingCollection(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCollectionSelect = (collectionId: string) => {
    setSelectedCollectionId(collectionId);
  };

  const handleBackToCollections = () => {
    setSelectedCollectionId(null);
  };

  const handleCopyAIPrompt = async (collection: QuoteCollection, collectionQuotes: Quote[]) => {
    const categoryList = ALL_QUOTE_CATEGORIES.map(
      (cat) => `  - ${cat}: ${QUOTE_CATEGORIES[cat]}`
    ).join('\n');

    const existingQuotesList =
      collectionQuotes.length > 0
        ? collectionQuotes.map((q) => `  - "${q.text}" — ${q.author} (${q.category})`).join('\n')
        : '  (No quotes yet)';

    // Check if all quotes are from the same author
    const uniqueAuthors = new Set(collectionQuotes.map((q) => q.author));
    const isSingleAuthor = uniqueAuthors.size === 1 && collectionQuotes.length > 0;
    const singleAuthorName = isSingleAuthor ? collectionQuotes[0].author : null;

    const authorInstruction = isSingleAuthor
      ? `3. All quotes must be from **${singleAuthorName}** (this is an author-specific collection)`
      : '3. Offer variety in authors and perspectives';

    const prompt = `Generate more quotes for my "${collection.name}" collection.

## Collection Details
- **Name**: ${collection.name}
${collection.description ? `- **Description**: ${collection.description}` : ''}
${isSingleAuthor ? `- **Author Focus**: ${singleAuthorName}` : ''}

## Existing Quotes in Collection (${collectionQuotes.length} quotes)
${existingQuotesList}

## Your Task
Generate 10-15 NEW quotes that complement this collection. The new quotes should:
1. Match the theme/vibe of the existing quotes
2. NOT duplicate any existing quotes
${authorInstruction}
4. Be authentic, verified quotes (not made up)

## Output Format (CSV)
Provide the quotes in CSV format with these columns:
- text (required): The quote text (without surrounding quotes)
- author (required): Who said/wrote the quote
- category (required): One of the categories below
- source (optional): Book, speech, or reference
- notes (optional): Why this quote fits the collection

## Available Categories
${categoryList}

## Example Output
\`\`\`csv
text,author,category,source,notes
The only way to do great work is to love what you do,Steve Jobs,inspiration,Stanford commencement speech 2005,Fits the motivational theme
\`\`\`

Please generate the CSV data now:`;

    try {
      await navigator.clipboard.writeText(prompt);
      useToastStore.getState().success('AI prompt copied to clipboard');
    } catch {
      useToastStore.getState().error('Failed to copy prompt');
    }
  };

  if (selectedCollection) {
    const collectionQuotes = getQuotesInCollection(selectedCollection.id);

    return (
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBackToCollections}
            className={iconButton}
            aria-label="Back to collections"
            title="Back to collections"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-lg font-semibold text-primary">
              {selectedCollection.name}
            </h3>
            {selectedCollection.description && (
              <p className="truncate text-sm text-secondary">{selectedCollection.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleCopyAIPrompt(selectedCollection, collectionQuotes)}
            className="focus-ring flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm text-secondary backdrop-blur-md transition-colors hover:text-primary"
            title="Copy AI prompt to generate more quotes for this collection"
          >
            <Copy className="size-4" />
            <span className="hidden sm:inline">Copy AI Prompt</span>
          </button>
          <button
            type="button"
            onClick={() => setAddingToCollection(selectedCollection)}
            className={primaryButton}
          >
            <ListPlus className="size-4" />
            Add Quotes
          </button>
        </div>

        <section aria-label={`Quotes in ${selectedCollection.name}`} className={panel}>
          {collectionQuotes.length === 0 ? (
            <EmptyPanel title="No quotes here yet" hint="Use Add Quotes to fill this collection." />
          ) : (
            <ul className="divide-y divide-divider">
              {collectionQuotes.map((quote) => (
                <QuoteRow
                  key={quote.id}
                  quote={quote}
                  onEdit={setEditingQuote}
                  onDelete={(id) => removeWithUndo([id], 'Deleting quote')}
                  onToggleFavorite={toggleFavorite}
                  onToggleHidden={handleToggleHidden}
                />
              ))}
            </ul>
          )}
        </section>

        {editingQuote && (
          <EditQuoteModal
            quote={editingQuote}
            onClose={() => setEditingQuote(null)}
            onSave={editQuote}
          />
        )}

        {addingToCollection && (
          <AddQuotesToCollectionModal
            collection={addingToCollection}
            onClose={() => setAddingToCollection(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setEditingCollection(null);
            setShowCreateForm(true);
          }}
          className={primaryButton}
        >
          <Plus className="size-4" />
          New Collection
        </button>
      </div>

      {(showCreateForm || editingCollection) && (
        <div className="mt-4 rounded-xl border border-border bg-surface-elevated p-6 backdrop-blur-md">
          {editingCollection ? (
            <CollectionForm
              key={editingCollection.id}
              collection={editingCollection}
              onClose={() => setEditingCollection(null)}
            />
          ) : (
            <CollectionForm onClose={() => setShowCreateForm(false)} />
          )}
        </div>
      )}

      <section aria-label="Collections" className={panel}>
        {collections.length === 0 ? (
          <EmptyPanel
            title="No collections yet"
            hint="Group quotes into a collection, then show only that collection on new tabs."
          />
        ) : (
          <ul className="divide-y divide-divider">
            {collections.map((collection) => {
              const count = getQuoteCount(collection.id);
              return (
                <li
                  key={collection.id}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-variant focus-within:bg-surface-variant"
                >
                  <button
                    type="button"
                    onClick={() => handleCollectionSelect(collection.id)}
                    className="focus-ring min-w-0 flex-1 rounded-md text-left"
                  >
                    <span className="block truncate text-base font-medium text-primary">
                      {collection.name}
                    </span>
                    <span className="mt-0.5 flex min-w-0 gap-2 text-xs text-secondary">
                      <span className="shrink-0 tabular-nums">{quoteCount(count)}</span>
                      {collection.description && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{collection.description}</span>
                        </>
                      )}
                    </span>
                  </button>

                  <div className={cn('flex shrink-0 items-center gap-0.5', REVEAL)}>
                    <button
                      type="button"
                      onClick={() => setAddingToCollection(collection)}
                      className={iconButton}
                      aria-label="Add quotes to collection"
                      title="Add quotes to collection"
                    >
                      <ListPlus className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateForm(false);
                        setEditingCollection(collection);
                      }}
                      className={iconButton}
                      aria-label="Edit collection"
                      title="Edit collection"
                    >
                      <Edit2 className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCollection(collection)}
                      className={cn(iconButton, 'hover:text-error')}
                      aria-label="Delete collection"
                      title="Delete collection"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmationDialog
        isOpen={!!deletingCollection}
        onClose={() => setDeletingCollection(null)}
        onConfirm={handleDelete}
        title="Delete Collection"
        message={`Delete "${deletingCollection?.name}"? Its quotes stay in your library; they just leave the collection.`}
        confirmText="Delete"
        variant="danger"
        isLoading={isDeleting}
      />

      {addingToCollection && (
        <AddQuotesToCollectionModal
          collection={addingToCollection}
          onClose={() => setAddingToCollection(null)}
        />
      )}
    </div>
  );
};

const panel =
  'mt-5 overflow-hidden rounded-xl border border-border bg-surface-elevated backdrop-blur-md';

const primaryButton =
  'focus-ring flex h-10 items-center gap-2 rounded-lg bg-primary-fill px-4 text-sm font-medium text-on-primary-fill transition-colors hover:bg-primary-fill-hover';

function EmptyPanel({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="text-base font-medium text-primary">{title}</p>
      <p className="mt-1 text-sm text-secondary">{hint}</p>
    </div>
  );
}
