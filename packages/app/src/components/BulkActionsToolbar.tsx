import type { QuoteCollection } from '@cuewise/shared';
import { cn, Popover, PopoverContent, PopoverTrigger } from '@cuewise/ui';
import { Eye, EyeOff, FolderPlus, Heart, HeartOff, Trash2, X } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

interface BulkActionsToolbarProps {
  selectedCount: number;
  totalCount: number;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onBulkFavorite: () => void;
  onBulkUnfavorite: () => void;
  onBulkHide: () => void;
  onBulkUnhide: () => void;
  /** Absent when nothing selected can be deleted. */
  onBulkDelete?: () => void;
  onBulkAddToCollection?: (collectionId: string) => void;
  collections?: QuoteCollection[];
  hasSelectedFavorites: boolean;
  hasSelectedUnfavorited: boolean;
  hasSelectedHidden: boolean;
  hasSelectedVisible: boolean;
  isLoading?: boolean;
}

const action =
  'focus-ring flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-primary hover:bg-surface-variant rounded-md transition-colors disabled:opacity-50';

export const BulkActionsToolbar: React.FC<BulkActionsToolbarProps> = ({
  selectedCount,
  totalCount,
  onSelectAll,
  onClearSelection,
  onBulkFavorite,
  onBulkUnfavorite,
  onBulkHide,
  onBulkUnhide,
  onBulkDelete,
  onBulkAddToCollection,
  collections = [],
  hasSelectedFavorites,
  hasSelectedUnfavorited,
  hasSelectedHidden,
  hasSelectedVisible,
  isLoading = false,
}) => {
  const [isCollectionPopoverOpen, setIsCollectionPopoverOpen] = useState(false);

  if (selectedCount === 0) {
    return null;
  }

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className="sticky bottom-4 z-30 mx-auto mt-4 w-fit max-w-full rounded-xl border border-border bg-surface-elevated p-1.5 shadow-lg backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center gap-1">
        <span className="px-2 text-sm font-medium text-primary">{selectedCount} selected</span>
        {selectedCount < totalCount && (
          <button
            type="button"
            onClick={onSelectAll}
            disabled={isLoading}
            className="focus-ring px-2 py-1.5 text-sm text-secondary hover:text-primary rounded-md transition-colors disabled:opacity-50"
          >
            Select all {totalCount}
          </button>
        )}
        <div className="mx-1 h-5 w-px bg-border" />

        {hasSelectedUnfavorited && (
          <button
            type="button"
            onClick={onBulkFavorite}
            disabled={isLoading}
            className={action}
            title="Add to favorites"
          >
            <Heart className="size-4" />
            Favorite
          </button>
        )}
        {hasSelectedFavorites && (
          <button
            type="button"
            onClick={onBulkUnfavorite}
            disabled={isLoading}
            className={action}
            title="Remove from favorites"
          >
            <HeartOff className="size-4" />
            Unfavorite
          </button>
        )}
        {hasSelectedVisible && (
          <button
            type="button"
            onClick={onBulkHide}
            disabled={isLoading}
            className={action}
            title="Hide from new tabs"
          >
            <EyeOff className="size-4" />
            Hide
          </button>
        )}
        {hasSelectedHidden && (
          <button
            type="button"
            onClick={onBulkUnhide}
            disabled={isLoading}
            className={action}
            title="Show on new tabs"
          >
            <Eye className="size-4" />
            Show
          </button>
        )}

        {collections.length > 0 && onBulkAddToCollection && (
          <Popover open={isCollectionPopoverOpen} onOpenChange={setIsCollectionPopoverOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={isLoading}
                className={action}
                title="Add to collection"
              >
                <FolderPlus className="size-4" />
                Add to Collection
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-48 p-1 bg-surface/95 backdrop-blur-xl" align="start">
              <div className="max-h-48 overflow-y-auto">
                {collections.map((collection) => (
                  <button
                    key={collection.id}
                    type="button"
                    onClick={() => {
                      onBulkAddToCollection(collection.id);
                      setIsCollectionPopoverOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-primary hover:bg-surface-variant focus-visible:bg-surface-variant focus-visible:outline-none rounded-md transition-colors text-left"
                  >
                    <FolderPlus className="size-4 text-secondary" />
                    <span className="truncate">{collection.name}</span>
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        )}

        {onBulkDelete && (
          <button
            type="button"
            onClick={onBulkDelete}
            disabled={isLoading}
            className={cn(action, 'text-error')}
            title="Delete your quotes"
          >
            <Trash2 className="size-4" />
            Delete
          </button>
        )}

        <button
          type="button"
          onClick={onClearSelection}
          className="focus-ring p-1.5 text-secondary hover:text-primary hover:bg-surface-variant rounded-md transition-colors"
          aria-label="Clear selection"
          title="Clear selection"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
};
