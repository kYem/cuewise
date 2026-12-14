import { APP_LINKS, LATEST_RELEASE } from '@cuewise/shared';
import { X } from 'lucide-react';
import type React from 'react';

interface WhatsNewNoticeProps {
  onSeen: () => void;
}

export const WhatsNewNotice: React.FC<WhatsNewNoticeProps> = ({ onSeen }) => (
  <div className="group photo-chip photo-text flex items-center gap-1 rounded-full py-1 pr-1 pl-2 text-sm text-photo-secondary">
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
