import { AlertCircle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type React from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import { cn } from '../lib/utils';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
  /** Bumped when a repeat is collapsed into this toast, which restarts its auto-dismiss. */
  repeatedAt?: number;
  /** How many repeats have been collapsed into this toast — 1 after the first. */
  repeats?: number;
  action?: { label: string; onClick: () => void };
}

interface ToastItemProps {
  toast: Toast;
  onClose: (id: string) => void;
}

const ToastItem: React.FC<ToastItemProps> = ({ toast, onClose }) => {
  const [isVisible, setIsVisible] = useState(false);

  const handleClose = () => {
    setIsVisible(false);
    // Wait for animation to complete before removing
    setTimeout(() => {
      onClose(toast.id);
    }, 300);
  };
  const autoDismiss = useEffectEvent(handleClose);

  useEffect(() => {
    // Trigger animation on mount
    requestAnimationFrame(() => {
      setIsVisible(true);
    });

    // Auto-dismiss after duration
    if (toast.duration && toast.duration > 0) {
      const timer = setTimeout(() => {
        autoDismiss();
      }, toast.duration);

      return () => clearTimeout(timer);
    }
  }, [toast.duration, toast.repeatedAt]);

  const getIcon = () => {
    switch (toast.type) {
      case 'success':
        return <CheckCircle2 className="h-5 w-5" />;
      case 'error':
        return <XCircle className="h-5 w-5" />;
      case 'warning':
        return <AlertCircle className="h-5 w-5" />;
      case 'info':
        return <Info className="h-5 w-5" />;
    }
  };

  // Use role="alert" for errors (assertive), role="status" for others (polite)
  const role = toast.type === 'error' ? 'alert' : 'status';

  return (
    <div
      role={role}
      data-toast={toast.type}
      aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
      className={cn(
        'flex items-start gap-3 p-4 rounded-lg border transition-all duration-300 min-w-[300px] max-w-[500px]',
        'border-(--toast-border) bg-(--toast-bg) text-(--toast-fg) [backdrop-filter:var(--toast-backdrop)] [box-shadow:var(--toast-shadow)]',
        isVisible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0 pointer-events-none'
      )}
    >
      <div data-toast-icon className="flex-shrink-0 text-(--toast-icon)" aria-hidden="true">
        {getIcon()}
      </div>
      <p className="flex-1 text-sm font-medium">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
            handleClose();
          }}
          className="flex-shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold underline-offset-2 hover:underline"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={handleClose}
        data-toast-close
        className="flex-shrink-0 rounded-md p-1 text-(--toast-close) transition-colors hover:bg-(--toast-close-hover)"
        aria-label="Close notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

interface ToastContainerProps {
  toasts: Toast[];
  onClose: (id: string) => void;
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'top-center';
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onClose,
  position = 'top-right',
}) => {
  const getPositionStyles = () => {
    switch (position) {
      case 'top-right':
        return 'top-20 right-4';
      case 'top-left':
        return 'top-20 left-4';
      case 'bottom-right':
        return 'bottom-4 right-4';
      case 'bottom-left':
        return 'bottom-4 left-4';
      case 'top-center':
        return 'top-20 left-1/2 -translate-x-1/2';
    }
  };

  return (
    <div className={cn('fixed z-[100] flex flex-col gap-2', getPositionStyles())}>
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onClose={onClose} />
      ))}
    </div>
  );
};
