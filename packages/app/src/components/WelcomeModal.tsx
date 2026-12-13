import type React from 'react';
import { useDialogChrome } from '../hooks/useDialogChrome';
import { isTextEntryEvent } from '../utils/keyboard-shortcut';
import { WidgetPicker } from './widgets/WidgetPicker';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSignIn?: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ isOpen, onClose, onSignIn }) => {
  // Not while typing: onboarding never reopens, so Escape meant as "clear this field" would
  // retire it for the life of the profile.
  useDialogChrome({ open: isOpen, onClose, ignoreEscape: isTextEntryEvent });

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
      <button
        type="button"
        className="absolute inset-0 bg-black/40 backdrop-blur-sm cursor-default"
        onClick={onClose}
        aria-label="Close welcome modal"
        tabIndex={-1}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Cuewise"
        className="relative flex flex-col bg-surface-elevated rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-hidden animate-slide-up"
      >
        <div className="flex-shrink-0 px-6 pt-6 pb-4 text-center">
          <div className="flex justify-center mb-3">
            <img
              src="/icons/icon.svg"
              alt="Cuewise logo"
              className="w-14 h-14 rounded-2xl shadow-sm"
            />
          </div>
          <h2 className="text-2xl font-bold text-primary">Welcome to Cuewise!</h2>
          <p className="mt-2 text-secondary">Your personal productivity companion</p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
          <WidgetPicker showPresets />
        </div>

        <div className="flex flex-shrink-0 gap-2 px-6 pb-6 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg bg-primary-fill px-4 py-3 font-medium text-on-primary-fill transition-colors hover:bg-primary-fill-hover focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
          >
            Done
          </button>
        </div>

        {onSignIn && (
          <p className="-mt-2 flex-shrink-0 px-6 pb-5 text-center text-xs text-secondary">
            Want an encrypted backup?{' '}
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignIn();
              }}
              className="rounded font-medium text-primary-600 underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              Sign in to sync
            </button>
          </p>
        )}
      </div>
    </div>
  );
};
