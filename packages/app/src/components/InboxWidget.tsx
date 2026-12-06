import type { InboxNotice } from '@cuewise/shared';
import { cn, Popover, PopoverContent, PopoverTrigger } from '@cuewise/ui';
import { Mail } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import {
  type InboxWidgetEntry,
  markInboxSeen,
  readInboxSeenAt,
  readInboxWidget,
} from '../inbox/inbox-widget';

const REFRESH_MS = 60_000;
const SHOWN_PER_INBOX = 4;

function age(receivedAt: number, now: number): string {
  const minutes = Math.floor((now - receivedAt) / 60_000);
  if (minutes < 1) {
    return 'now';
  }
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h`;
  }
  return new Date(receivedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function addresses(emails: InboxNotice[]): string {
  return [...new Set(emails.flatMap((email) => (email.to ? [email.to] : [])))].join(', ');
}

function newest(entries: InboxWidgetEntry[]): number {
  return Math.max(
    0,
    ...entries.flatMap((entry) =>
      entry.status === 'watching' ? entry.emails.map((email) => email.receivedAt) : []
    )
  );
}

const EmailRow: React.FC<{ email: InboxNotice; unseen: boolean; now: number }> = ({
  email,
  unseen,
  now,
}) => (
  <li>
    <a
      href={email.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`${email.sender}: ${email.subject}`}
      className="flex items-start gap-2.5 px-3 py-2 transition-colors hover:bg-surface-variant focus-visible:bg-surface-variant"
    >
      <span
        aria-hidden="true"
        className={cn('mt-1.5 h-1.5 w-1.5 flex-none rounded-full', unseen && 'bg-primary-500')}
      />
      {unseen && <span className="sr-only">New: </span>}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm text-primary', unseen && 'font-semibold')}>
          {email.sender}
        </span>
        <span className="block truncate text-xs text-secondary">{email.subject}</span>
      </span>
      <time
        dateTime={new Date(email.receivedAt).toISOString()}
        className="flex-none pt-0.5 text-xs tabular-nums text-secondary"
      >
        {age(email.receivedAt, now)}
      </time>
    </a>
  </li>
);

/** New mail from the inboxes the watcher polls, read from what it last saved. */
export const InboxWidget: React.FC<{ onOpenSettings: () => void }> = ({ onOpenSettings }) => {
  const [entries, setEntries] = useState<InboxWidgetEntry[]>([]);
  const [seenAt, setSeenAt] = useState(0);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    const [next, seen] = await Promise.all([readInboxWidget(), readInboxSeenAt()]);
    setEntries(next);
    setNow(Date.now());
    return { next, seen };
  }, []);

  useEffect(() => {
    void refresh().then(({ seen }) => setSeenAt(seen));
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };
    const timer = setInterval(onVisible, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      void refresh().then(({ next: latest, seen }) => {
        setSeenAt(seen);
        void markInboxSeen(Math.max(seen, newest(latest)));
      });
    } else {
      void readInboxSeenAt().then(setSeenAt);
    }
  };

  const openSettings = () => {
    setOpen(false);
    onOpenSettings();
  };

  const watching = entries.flatMap((entry) =>
    entry.status === 'watching'
      ? [{ ...entry, emails: entry.emails.slice(0, SHOWN_PER_INBOX) }]
      : []
  );
  const needsKey = entries.filter((entry) => entry.status === 'not-connected' && entry.reauth);
  const unseen = watching.reduce(
    (sum, entry) => sum + entry.emails.filter((email) => email.receivedAt > seenAt).length,
    0
  );
  const tileLabel = [
    'Inbox',
    unseen > 0 && `${unseen} new`,
    needsKey.length > 0 && 'needs reconnecting',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={tileLabel} title="Inbox" className="home-tile relative">
          <Mail className={cn('h-5 w-5', unseen > 0 ? 'text-primary-600' : 'text-secondary')} />
          {(unseen > 0 || needsKey.length > 0) && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-surface',
                needsKey.length > 0 ? 'bg-error' : 'bg-primary-500'
              )}
            />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="Inbox" className="w-72 p-0" align="start">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-medium text-primary">Inbox</span>
          {unseen > 0 && <span className="text-xs text-secondary">{unseen} new</span>}
        </div>
        {needsKey.map((entry) => (
          <div
            key={entry.source.id}
            className="flex items-center justify-between gap-2 border-b border-border px-3 py-2"
          >
            <p className="text-xs text-error">{entry.source.label} needs reconnecting</p>
            <button
              type="button"
              onClick={openSettings}
              className="flex-none text-xs font-medium text-primary underline-offset-2 hover:underline"
            >
              Reconnect
            </button>
          </div>
        ))}
        {watching.length === 0 && needsKey.length === 0 && (
          <div className="px-3 py-4 text-center">
            <button
              type="button"
              onClick={openSettings}
              className="text-sm text-secondary underline-offset-2 hover:text-primary hover:underline"
            >
              Connect an inbox in Settings
            </button>
          </div>
        )}
        {watching.length > 0 && (
          <div className="max-h-[360px] overflow-y-auto py-1">
            {watching.map((entry) => (
              <section key={entry.source.id} aria-label={entry.source.label}>
                <a
                  href={entry.source.listUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={addresses(entry.emails) || entry.source.label}
                  className="flex items-baseline gap-1.5 px-3 pt-2 pb-1 text-xs text-secondary hover:text-primary"
                >
                  <span className="flex-none font-medium">{entry.source.label}</span>
                  <span className="min-w-0 truncate">{addresses(entry.emails)}</span>
                </a>
                {entry.emails.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-secondary">Nothing recent</p>
                ) : (
                  <ul>
                    {entry.emails.map((email) => (
                      <EmailRow
                        key={email.id}
                        email={email}
                        unseen={email.receivedAt > seenAt}
                        now={now}
                      />
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
        <div className="border-t border-border px-3 py-2">
          <button
            type="button"
            onClick={openSettings}
            className="text-xs text-secondary underline-offset-2 hover:text-primary hover:underline"
          >
            Inbox settings
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
