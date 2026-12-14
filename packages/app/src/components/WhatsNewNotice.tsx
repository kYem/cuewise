import { APP_LINKS, LATEST_RELEASE } from '@cuewise/shared';
import { X } from 'lucide-react';
import type React from 'react';

interface WhatsNewNoticeProps {
  onSeen: () => void;
}

export const WhatsNewNotice: React.FC<WhatsNewNoticeProps> = ({ onSeen }) => (
  <div className="group photo-text flex items-center gap-1 rounded-full bg-surface/80 py-1.5 pr-1.5 pl-3 text-sm text-photo-secondary shadow-md backdrop-blur-sm">
    <a
      href={APP_LINKS.whatsNew}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onSeen}
      className="rounded-md px-1 transition-colors hover:text-primary"
    >
      New in Cuewise: <span className="font-medium text-primary">{LATEST_RELEASE.headline}</span>
    </a>
    <button
      type="button"
      onClick={onSeen}
      aria-label="Dismiss what's new"
      className="rounded-full p-1 opacity-0 transition-opacity hover:text-primary group-hover:opacity-100 focus-visible:opacity-100"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  </div>
);
