import {
  ALL_QUOTE_CATEGORIES,
  QUOTE_CATEGORIES,
  type Quote,
  type QuoteCollection,
} from '@cuewise/shared';
import { ArrowLeft, Copy, Edit2, FolderOpen, ListPlus, Plus, Trash2 } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { useUndoableQuoteDelete } from '../hooks/useUndoableQuoteDelete';
import { useQuoteStore } from '../stores/quote-store';
import { useToastStore } from '../stores/toast-store';
import { AddQuotesToCollectionModal } from './AddQuotesToCollectionModal';
import { CollectionForm } from './CollectionForm';
import { ConfirmationDialog } from './ConfirmationDialog';
import { EditQuoteModal } from './EditQuoteModal';
import { QuoteRow } from './QuoteRow';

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

  // Show quotes in selected collection
  if (selectedCollection) {
    const collectionQuotes = getQuotesInCollection(selectedCollection.id);

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackToCollections}
            className="focus-ring p-2 text-secondary hover:text-primary hover:bg-surface-variant rounded-lg transition-colors"
            title="Back to collections"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-primary">{selectedCollection.name}</h3>
            {selectedCollection.description && (
              <p className="text-sm text-secondary">{selectedCollection.description}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopyAIPrompt(selectedCollection, collectionQuotes)}
              className="focus-ring flex items-center gap-2 px-3 py-2 text-secondary hover:text-primary border border-border rounded-lg hover:bg-surface-variant transition-colors text-sm"
              title="Copy AI prompt to generate more quotes for this collection"
            >
              <Copy className="w-4 h-4" />
              <span className="hidden sm:inline">Copy AI Prompt</span>
            </button>
            <button
              type="button"
              onClick={() => setAddingToCollection(selectedCollection)}
              className="focus-ring flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium"
            >
              <ListPlus className="w-4 h-4" />
              Add Quotes
            </button>
          </div>
        </div>

        {collectionQuotes.length === 0 ? (
          <div className="text-center py-8">
            <FolderOpen className="w-12 h-12 mx-auto text-tertiary mb-3" />
            <p className="text-secondary">No quotes in this collection</p>
            <p className="text-sm text-tertiary mt-1">Add quotes to get started</p>
          </div>
        ) : (
          <ul className="divide-y divide-divider overflow-hidden rounded-xl border border-border bg-surface-elevated backdrop-blur-md">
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-primary">Collections</h3>
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="focus-ring flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          New Collection
        </button>
      </div>

      {showCreateForm && (
        <div className="bg-surface-variant rounded-lg p-4 border border-border">
          <CollectionForm onClose={() => setShowCreateForm(false)} />
        </div>
      )}

      {editingCollection && (
        <div className="bg-surface-variant rounded-lg p-4 border border-border">
          <CollectionForm
            collection={editingCollection}
            onClose={() => setEditingCollection(null)}
          />
        </div>
      )}

      {!editingCollection && collections.length === 0 && (
        <div className="text-center py-8">
          <FolderOpen className="w-12 h-12 mx-auto text-tertiary mb-3" />
          <p className="text-secondary">No collections yet</p>
          <p className="text-sm text-tertiary mt-1">Create a collection to organize your quotes</p>
        </div>
      )}
      {!editingCollection && collections.length > 0 && (
        <div className="grid gap-3">
          {collections.map((collection) => {
            const quoteCount = getQuoteCount(collection.id);

            return (
              // biome-ignore lint/a11y/useSemanticElements: Card with nested action buttons requires div wrapper
              <div
                key={collection.id}
                className="focus-ring group flex items-center justify-between p-4 rounded-lg border transition-all cursor-pointer bg-surface border-border hover:bg-surface-variant"
                onClick={() => handleCollectionSelect(collection.id)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleCollectionSelect(collection.id);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-5 h-5 flex-shrink-0 text-tertiary" />
                    <h4 className="font-medium text-primary truncate">{collection.name}</h4>
                    <span className="text-sm text-secondary">
                      ({quoteCount} {quoteCount === 1 ? 'quote' : 'quotes'})
                    </span>
                  </div>
                  {collection.description && (
                    <p className="text-sm text-secondary mt-1 ml-7 truncate">
                      {collection.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAddingToCollection(collection);
                    }}
                    className="focus-ring p-2 text-secondary hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-lg transition-colors"
                    title="Add quotes to collection"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingCollection(collection);
                    }}
                    className="focus-ring p-2 text-secondary hover:text-primary hover:bg-surface-variant rounded-lg transition-colors"
                    title="Edit collection"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeletingCollection(collection);
                    }}
                    className="p-2 text-secondary focus-ring hover:text-error hover:bg-error/10 rounded-lg transition-colors"
                    title="Delete collection"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmationDialog
        isOpen={!!deletingCollection}
        onClose={() => setDeletingCollection(null)}
        onConfirm={handleDelete}
        title="Delete Collection"
        message={`Are you sure you want to delete "${deletingCollection?.name}"? Quotes in this collection will not be deleted, only removed from the collection.`}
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
