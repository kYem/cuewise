import { cn } from '@cuewise/ui';
import { FileSpreadsheet, MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useClickOutside } from '../hooks/useClickOutside';

interface QuoteRestorationMenuProps {
  missingSeedQuoteCount: number;
  onRestoreMissing: () => Promise<void>;
  onResetAll: () => void;
  onImportCSV: () => void;
  isLoading?: boolean;
}

export const QuoteRestorationMenu: React.FC<QuoteRestorationMenuProps> = ({
  missingSeedQuoteCount,
  onRestoreMissing,
  onResetAll,
  onImportCSV,
  isLoading = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useClickOutside(menuRef, () => setIsOpen(false), isOpen);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen]);

  const handleRestoreMissing = async () => {
    await onRestoreMissing();
    setIsOpen(false);
  };

  const handleResetAll = () => {
    onResetAll();
    setIsOpen(false);
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={isLoading}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="More actions"
        title="More actions"
        className={cn(
          'flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-primary transition-colors hover:bg-surface-variant',
          isLoading && 'opacity-50 cursor-not-allowed'
        )}
      >
        <MoreHorizontal className="size-5" />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-64 bg-surface-elevated rounded-lg shadow-xl border border-border z-20 overflow-hidden animate-fade-in"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsOpen(false);
              onImportCSV();
            }}
            className="w-full flex items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-variant text-primary"
          >
            <FileSpreadsheet className="w-5 h-5 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">Import from CSV</div>
              <div className="text-xs text-secondary mt-0.5">Add quotes from a spreadsheet</div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            aria-label={
              missingSeedQuoteCount > 0
                ? `Restore ${missingSeedQuoteCount} missing default quotes`
                : 'All default quotes are already present'
            }
            onClick={handleRestoreMissing}
            disabled={missingSeedQuoteCount === 0 || isLoading}
            className={cn(
              'w-full flex items-start gap-3 px-4 py-3 text-left transition-colors',
              missingSeedQuoteCount > 0
                ? 'hover:bg-surface-variant text-primary'
                : 'text-tertiary cursor-not-allowed'
            )}
          >
            <RotateCcw className="w-5 h-5 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">Restore missing quotes</div>
              <div className="text-xs text-secondary mt-0.5">
                {missingSeedQuoteCount > 0
                  ? `Add back ${missingSeedQuoteCount} deleted default ${missingSeedQuoteCount === 1 ? 'quote' : 'quotes'}`
                  : 'All default quotes are present'}
              </div>
            </div>
          </button>

          <div className="h-px bg-border" />

          <button
            type="button"
            role="menuitem"
            aria-label="Reset all quotes to factory defaults"
            onClick={handleResetAll}
            disabled={isLoading}
            className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-red-50 text-red-600 transition-colors"
          >
            <Trash2 className="w-5 h-5 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">Reset all quotes</div>
              <div className="text-xs text-red-500 mt-0.5">
                Delete all quotes and restore defaults
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};
