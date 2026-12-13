import { APP_LINKS, LATEST_RELEASE } from '@cuewise/shared';
import { Sprout, X } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { Modal } from './Modal';

const PANEL_ITEMS = 4;

interface WhatsNewNoticeProps {
  onSeen: () => void;
}

export const WhatsNewNotice: React.FC<WhatsNewNoticeProps> = ({ onSeen }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { items } = LATEST_RELEASE;

  return (
    <>
      <div className="mx-auto flex max-w-2xl items-center gap-3 rounded-full border border-border bg-surface/80 px-4 py-2 shadow-md backdrop-blur-sm">
        <Sprout className="h-4 w-4 flex-none text-primary-600" />
        <span className="text-sm text-primary">
          <span className="font-semibold">New:</span> {LATEST_RELEASE.headline}
        </span>
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="ml-auto flex-none whitespace-nowrap rounded-full bg-primary-fill px-3 py-1 text-xs font-semibold text-on-primary-fill transition-colors hover:bg-primary-fill-hover"
        >
          See what changed
        </button>
        <button
          type="button"
          onClick={onSeen}
          aria-label="Dismiss"
          className="flex-none rounded-full p-1 text-secondary transition-colors hover:bg-surface-variant hover:text-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <Modal
        isOpen={isOpen}
        onClose={onSeen}
        title={`What's new in ${LATEST_RELEASE.version}`}
        size="md"
      >
        <ul className="space-y-4">
          {items.slice(0, PANEL_ITEMS).map((item) => (
            <li key={item.text} className="text-sm text-primary">
              {item.text}
              {item.tryIt ? (
                <a
                  href={item.tryIt.href}
                  onClick={onSeen}
                  className="ml-2 whitespace-nowrap font-semibold text-primary-600 hover:underline"
                >
                  {item.tryIt.label}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
        <a
          href={APP_LINKS.whatsNew}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-block text-sm text-secondary hover:text-primary hover:underline"
        >
          {items.length > PANEL_ITEMS ? `See all ${items.length} changes` : 'Full release history'}
        </a>
      </Modal>
    </>
  );
};
