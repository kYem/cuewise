import { type InboxAction, type InboxNotice, logger, NO_SUBJECT } from '@cuewise/shared';
import { cn, Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@cuewise/ui';
import { Mail, MailOpen, RefreshCw, Settings, Trash2 } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { senderName } from '../gmail/gmail-inbox-host';
import { useMoreBelow } from '../hooks/useMoreBelow';
import {
  countNewMail,
  emptyInboxNote,
  type InboxWidgetEntry,
  inboxEmailAction,
  inboxListUrl,
  isUnseenEmail,
  markInboxSeen,
  newestReceivedAt,
  newMailLabel,
  readInboxSeenAt,
  readInboxWidget,
  requestInboxCheck,
  type WatchingInboxEntry,
} from '../inbox/inbox-widget';
import { useSettingsStore } from '../stores/settings-store';
import { InboxProviderLogo } from './InboxProviderLogo';

const REFRESH_MS = 60_000;
const SHOWN_ALONE = 4;
const SHOWN_EACH = 3;
const ADDRESS_HEAD = 14;
const ADDRESS_TAIL = 18;

export function age(receivedAt: number, now: number): string {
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
  const date = new Date(receivedAt);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(!sameYear && { year: 'numeric' }),
  });
}

/** Cuts from the middle, since two of a user's addresses usually differ at the domain. */
export function shortAddress(address: string): string {
  if (address.length <= ADDRESS_HEAD + ADDRESS_TAIL + 1) {
    return address;
  }
  return `${address.slice(0, ADDRESS_HEAD)}…${address.slice(-ADDRESS_TAIL)}`;
}

function addresses(entry: WatchingInboxEntry): string[] {
  const all = [...new Set(entry.emails.flatMap((email) => (email.to ? [email.to] : [])))];
  return all.length === 0 && entry.address !== undefined ? [entry.address] : all;
}

function addressLabel(all: string[]): string {
  const first = shortAddress(all[0] ?? '');
  return all.length <= 1 ? first : `${first} +${all.length - 1}`;
}

/** The short label and, for its title, every address the mail went to, else the account's own. */
export function inboxAddressLabel(entry: WatchingInboxEntry): { label: string; all: string } {
  const all = addresses(entry);
  return { label: addressLabel(all), all: all.join(', ') };
}

function logRefreshFailure(cause: unknown): void {
  logger.warn('Could not refresh the inbox widget', { cause });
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

export const EmailRow: React.FC<{
  email: InboxNotice;
  unseen: boolean;
  now: number;
  /** Absent where the email can't be changed from here, which hides its actions. */
  onAction?: (action: InboxAction) => Promise<void>;
}> = ({ email, unseen, now, onAction }) => {
  const [busy, setBusy] = useState(false);
  const counts = useSettingsStore((state) => state.settings.inboxCounts);
  const run = (action: InboxAction) => {
    if (onAction === undefined || busy) {
      return;
    }
    setBusy(true);
    onAction(action)
      .catch((error: unknown) => logger.warn('Could not change the email', { action, error }))
      .finally(() => setBusy(false));
  };
  return (
    <li className="group relative">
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
        {unseen && <span className="sr-only">{counts === 'unread' ? 'Unread' : 'New'}: </span>}
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-sm text-primary', unseen && 'font-semibold')}>
            <SenderLabel sender={email.sender} />
          </span>
          <span
            className={cn(
              'block truncate text-xs text-secondary',
              email.subject === NO_SUBJECT && 'italic'
            )}
          >
            {email.subject}
          </span>
        </span>
        <time
          dateTime={new Date(email.receivedAt).toISOString()}
          className={cn(
            'flex-none pt-0.5 text-xs tabular-nums text-secondary',
            onAction !== undefined && 'group-focus-within:invisible group-hover:invisible'
          )}
        >
          {age(email.receivedAt, now)}
        </time>
      </a>
      {onAction !== undefined && (
        <div className="absolute top-1 right-2 flex gap-0.5 rounded-md bg-surface-variant opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <RowAction label="Mark read" disabled={busy} onClick={() => run('read')}>
            <MailOpen className="h-3.5 w-3.5" />
          </RowAction>
          <RowAction label="Delete" disabled={busy} onClick={() => run('trash')}>
            <Trash2 className="h-3.5 w-3.5" />
          </RowAction>
        </div>
      )}
    </li>
  );
};

const RowAction: React.FC<{
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, disabled, onClick, children }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
    className="rounded p-1.5 text-secondary transition-colors hover:bg-surface hover:text-primary focus-visible:text-primary disabled:opacity-50"
  >
    {children}
  </button>
);

/** New mail from the inboxes the watcher polls, read from what it last saved. */
export const InboxWidget: React.FC<{ onOpenSettings: () => void }> = ({ onOpenSettings }) => {
  const [entries, setEntries] = useState<InboxWidgetEntry[]>([]);
  const [seenAt, setSeenAt] = useState(0);
  const [open, setOpen] = useState(false);
  const [checksRunning, setChecksRunning] = useState(0);
  const checking = checksRunning > 0;
  const [now, setNow] = useState(() => Date.now());
  const position = useSettingsStore((state) => state.settings.inboxPosition);
  const counts = useSettingsStore((state) => state.settings.inboxCounts);

  const refresh = useCallback(async () => {
    let next = await readInboxWidget();
    if (next.some((entry) => entry.status === 'watching' && entry.checking)) {
      setChecksRunning((running) => running + 1);
      try {
        await requestInboxCheck().catch((error: unknown) => {
          logger.debug('Inbox check on open failed; the next wake retries', { error });
        });
        next = await readInboxWidget();
      } finally {
        setChecksRunning((running) => running - 1);
      }
    }
    setEntries(next);
    setNow(Date.now());
    // The mail still shows when the seen time can't be read; only the new-mail marks wait.
    const seen = await readInboxSeenAt().catch((cause: unknown) => {
      logRefreshFailure(cause);
      return null;
    });
    return { next, seen };
  }, []);

  useEffect(() => {
    refresh()
      .then(({ seen }) => {
        if (seen !== null) {
          setSeenAt(seen);
        }
      })
      .catch(logRefreshFailure);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refresh().catch(logRefreshFailure);
      }
    };
    const timer = setInterval(onVisible, REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const withRefresh = (act: ((action: InboxAction) => Promise<void>) | undefined) =>
    act === undefined
      ? undefined
      : async (action: InboxAction) => {
          await act(action);
          await refresh();
        };

  const refreshAndMarkSeen = () =>
    refresh().then(({ next: latest, seen }) => {
      if (seen === null) {
        return;
      }
      setSeenAt(seen);
      return markInboxSeen(Math.max(seen, newestReceivedAt(latest)));
    });

  const checkNow = () => {
    setChecksRunning((running) => running + 1);
    requestInboxCheck()
      .catch((error: unknown) => logger.warn('Inbox check from the widget failed', { error }))
      .then(refreshAndMarkSeen)
      .catch(logRefreshFailure)
      .finally(() => setChecksRunning((running) => running - 1));
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      refreshAndMarkSeen().catch(logRefreshFailure);
    } else {
      readInboxSeenAt().then(setSeenAt).catch(logRefreshFailure);
    }
  };

  const openSettings = () => {
    setOpen(false);
    onOpenSettings();
  };

  const watching = entries.flatMap((entry) => (entry.status === 'watching' ? [entry] : []));
  const needsKey = entries.filter((entry) => entry.status === 'not-connected' && entry.reauth);
  const { count: unseen, more } = countNewMail(entries, seenAt, counts);
  const unseenText = newMailLabel({ count: unseen, more }, counts);
  const solo = watching.length === 1 && needsKey.length === 0 ? watching[0] : null;
  const shown = watching.length > 1 ? SHOWN_EACH : SHOWN_ALONE;
  const list = useMoreBelow();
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
          {solo ? (
            <a
              href={inboxListUrl(solo)}
              target="_blank"
              rel="noopener noreferrer"
              className="group focus-ring flex min-w-0 items-baseline gap-1.5 rounded-sm"
            >
              <InboxProviderLogo
                provider={solo.source.id}
                className="h-3.5 w-3.5 flex-none self-center text-secondary"
              />
              <span className="flex-none text-sm font-medium text-primary underline-offset-2 group-hover:underline">
                {solo.source.label}
              </span>
              <span className="truncate text-xs text-secondary" title={inboxAddressLabel(solo).all}>
                {inboxAddressLabel(solo).label}
              </span>
            </a>
          ) : (
            <span className="text-sm font-medium text-primary">Inbox</span>
          )}
          <div className="flex items-center gap-2">
            {unseen > 0 && (
              <span className="whitespace-nowrap text-xs text-secondary">{unseenText}</span>
            )}
            <button
              type="button"
              onClick={checkNow}
              disabled={checking}
              aria-label="Check for new mail"
              title="Check for new mail"
              className="text-secondary transition-colors hover:text-primary disabled:opacity-60"
            >
              <RefreshCw
                className={cn('h-3.5 w-3.5', checking && 'animate-spin motion-reduce:animate-none')}
              />
            </button>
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
          <div
            ref={list.listRef}
            onScroll={list.measure}
            className={cn(
              'max-h-[60vh] overflow-y-auto py-1',
              list.moreBelow &&
                '[mask-image:linear-gradient(to_bottom,#000_calc(100%-2.5rem),transparent)]'
            )}
          >
            <div ref={list.contentRef}>
              {watching.map((entry) => {
                const all = addresses(entry);
                const note = emptyInboxNote(entry, checking);
                return (
                  <section
                    key={entry.source.id}
                    aria-label={entry.source.label}
                    className="[&+&]:mt-1 [&+&]:border-t [&+&]:border-border [&+&]:pt-1"
                  >
                    {(solo === null || note !== null) && (
                      <a
                        href={inboxListUrl(entry)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block transition-colors hover:bg-surface-variant focus-visible:bg-surface-variant"
                      >
                        {solo === null && (
                          <h3
                            title={all.length > 1 ? all.join(', ') : undefined}
                            className="flex items-baseline gap-1.5 px-3 pt-2 pb-1 text-xs"
                          >
                            <InboxProviderLogo
                              provider={entry.source.id}
                              className="h-3 w-3 flex-none self-center text-secondary"
                            />
                            <span className="flex-none font-medium text-primary">
                              {entry.source.label}
                            </span>
                            <span className="min-w-0 truncate text-secondary">
                              {addressLabel(all)}
                            </span>
                          </h3>
                        )}
                        {note !== null && (
                          <p className="px-3 py-2 text-sm text-secondary">
                            {solo !== null && (
                              <span className="sr-only">{entry.source.label}: </span>
                            )}
                            {note}
                          </p>
                        )}
                      </a>
                    )}
                    {note === null && (
                      <ul>
                        {entry.emails.slice(0, shown).map((email) => (
                          <EmailRow
                            key={email.id}
                            email={email}
                            unseen={isUnseenEmail(entry, email, seenAt, counts)}
                            now={now}
                            onAction={withRefresh(inboxEmailAction(entry, email))}
                          />
                        ))}
                      </ul>
                    )}
                    {entry.emails.length > shown && (
                      <a
                        href={inboxListUrl(entry)}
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
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};
