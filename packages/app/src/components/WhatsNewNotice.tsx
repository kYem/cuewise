import { APP_LINKS, WHATS_NEW } from '@cuewise/shared';
import { Sparkles, X } from 'lucide-react';
import type React from 'react';

interface WhatsNewNoticeProps {
  onSeen: () => void;
}

export const WhatsNewNotice: React.FC<WhatsNewNoticeProps> = ({ onSeen }) => (
  <div className="mx-auto flex max-w-2xl items-center gap-3 rounded-full border border-border bg-surface/80 px-4 py-2 shadow-md backdrop-blur-sm">
    <Sparkles className="h-4 w-4 flex-none text-primary-600" />
    <span className="text-sm text-primary">
      <span className="font-semibold">New:</span> {WHATS_NEW.headline}
    </span>
    <a
      href={APP_LINKS.whatsNew}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onSeen}
      className="ml-auto flex-none whitespace-nowrap rounded-full bg-primary-fill px-3 py-1 text-xs font-semibold text-on-primary-fill transition-colors hover:bg-primary-fill-hover"
    >
      See what changed
    </a>
    <button
      type="button"
      onClick={onSeen}
      aria-label="Dismiss"
      className="flex-none rounded-full p-1 text-secondary transition-colors hover:bg-surface-variant hover:text-primary"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  </div>
);
