import { type InboxNotice, logger } from '@cuewise/shared';
import { cn, Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@cuewise/ui';
import { Mail, Settings } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { senderName } from '../gmail/gmail-inbox-host';
import { INBOX_RECENT_KEPT } from '../inbox/inbox-watcher';
import {
  type InboxWidgetEntry,
  markInboxSeen,
  readInboxSeenAt,
  readInboxWidget,
  requestInboxCheck,
} from '../inbox/inbox-widget';
import { useSettingsStore } from '../stores/settings-store';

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

function addresses(emails: InboxNotice[]): string[] {
  return [...new Set(emails.flatMap((email) => (email.to ? [email.to] : [])))];
}

function addressLabel(all: string[]): string {
  if (all.length <= 1) {
    return all[0] ?? '';
  }
  return `${all[0]} +${all.length - 1}`;
}

function newest(entries: InboxWidgetEntry[]): number {
  return Math.max(
    0,
    ...entries.flatMap((entry) =>
      entry.status === 'watching' ? entry.emails.map((email) => email.receivedAt) : []
    )
  );
}

const SenderLabel: React.FC<{ sender: string }> = ({ sender }) => {
  const name = senderName(sender);
  const at = name.indexOf('@');
  if (at <= 0 || name.includes(' ')) {
    return <>{name}</>;
  }
  return (
    <>
      {name.slice(0, at)}
      <span className="text-xs font-normal text-secondary">{name.slice(at)}</span>
    </>
  );
};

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
      className="flex items-start gap-2.5 px-3 py-1.5 transition-colors hover:bg-surface-variant focus-visible:bg-surface-variant"
    >
      <span
        aria-hidden="true"
        className={cn('mt-1.5 h-1.5 w-1.5 flex-none rounded-full', unseen && 'bg-primary-500')}
      />
      {unseen && <span className="sr-only">New: </span>}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm text-primary', unseen && 'font-semibold')}>
          <SenderLabel sender={email.sender} />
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
  const position = useSettingsStore((state) => state.settings.inboxPosition);

  const refresh = useCallback(async () => {
    let next = await readInboxWidget();
    if (next.some((entry) => entry.status === 'watching' && entry.checking)) {
      await requestInboxCheck().catch((error: unknown) => {
        logger.debug('Inbox check on open failed; the next wake retries', { error });
      });
      next = await readInboxWidget();
    }
    const seen = await readInboxSeenAt();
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

  const watching = entries.flatMap((entry) => (entry.status === 'watching' ? [entry] : []));
  const needsKey = entries.filter((entry) => entry.status === 'not-connected' && entry.reauth);
  const unseenPerInbox = watching.map(
    (entry) => entry.emails.filter((email) => email.receivedAt > seenAt).length
  );
  const unseen = unseenPerInbox.reduce((sum, count) => sum + count, 0);
  // The watcher keeps only the newest few, so a full set of unseen may hide more.
  const unseenText = `${unseen}${unseenPerInbox.some((count) => count >= INBOX_RECENT_KEPT) ? '+' : ''} new`;
  const solo = watching.length === 1 && needsKey.length === 0 ? watching[0] : null;
  const tileLabel = ['Inbox', unseen > 0 && unseenText, needsKey.length > 0 && 'needs reconnecting']
    .filter(Boolean)
    .join(', ');

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverAnchor asChild>
        <span className="inline-flex">
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={tileLabel}
              title="Inbox"
              className="home-tile relative"
            >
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
        </span>
      </PopoverAnchor>
      <PopoverContent
        aria-label="Inbox"
        className="w-72 p-0"
        align={position === 'right' ? 'end' : 'start'}
      >
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="flex-none text-sm font-medium text-primary">
              {solo?.source.label ?? 'Inbox'}
            </span>
            {solo && (
              <span
                className="truncate text-xs text-secondary"
                title={addresses(solo.emails).join(', ')}
              >
                {addressLabel(addresses(solo.emails))}
              </span>
            )}
          </span>
          <div className="flex items-center gap-2">
            {unseen > 0 && <span className="text-xs text-secondary">{unseenText}</span>}
            <button
              type="button"
              onClick={openSettings}
              aria-label="Inbox settings"
              title="Inbox settings"
              className="text-secondary transition-colors hover:text-primary"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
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
          <div className="max-h-[60vh] overflow-y-auto py-1">
            {watching.map((entry) => {
              const all = addresses(entry.emails);
              return (
                <section
                  key={entry.source.id}
                  aria-label={entry.source.label}
                  className="[&+&]:mt-1 [&+&]:border-t [&+&]:border-border [&+&]:pt-1"
                >
                  {solo === null && (
                    <h3
                      title={all.join(', ') || undefined}
                      className="flex items-baseline gap-1.5 px-3 pt-2 pb-1 text-xs"
                    >
                      <span className="flex-none font-medium text-primary">
                        {entry.source.label}
                      </span>
                      <span className="min-w-0 truncate text-secondary">{addressLabel(all)}</span>
                    </h3>
                  )}
                  {entry.emails.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-secondary">
                      {entry.checking ? 'Checking for mail…' : 'Nothing recent'}
                    </p>
                  ) : (
                    <ul>
                      {entry.emails.slice(0, SHOWN_PER_INBOX).map((email) => (
                        <EmailRow
                          key={email.id}
                          email={email}
                          unseen={email.receivedAt > seenAt}
                          now={now}
                        />
                      ))}
                    </ul>
                  )}
                  {entry.emails.length > SHOWN_PER_INBOX && (
                    <a
                      href={entry.source.listUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block px-3 pt-1 pb-2 text-xs font-medium text-primary underline-offset-2 hover:underline"
                    >
                      More in {entry.source.label}
                    </a>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};
