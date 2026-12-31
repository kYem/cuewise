import { useSettingsStore } from '@cuewise/app/settings-store';
import {
  countNewMail,
  EmailRow,
  emptyInboxNote,
  formatReminderClock,
  INBOX_SECTION_ID,
  InboxProviderLogo,
  type InboxWidgetEntry,
  inboxAddressLabel,
  inboxEmailAction,
  inboxListUrl,
  inboxStateKey,
  inboxWidgetSources,
  isUnseenEmail,
  livePrompts,
  markInboxSeen,
  newestReceivedAt,
  newMailLabel,
  type ReminderAnswer,
  ReminderPromptBody,
  readInboxSeenAt,
  readInboxWidget,
  requestInboxCheck,
  useReminderPromptStore,
} from '@cuewise/app/toolbar-overview';
import { type InboxAction, logger, type Reminder } from '@cuewise/shared';
import { getReminders } from '@cuewise/storage';
import { AlarmClock, CircleCheck, Plus, RefreshCw, Settings } from 'lucide-react';
import type React from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

const SHOWN_EACH = 3;

function openSettings(): void {
  const section = inboxWidgetSources().length > 0 ? `/${INBOX_SECTION_ID}` : '';
  chrome.tabs
    .create({ url: chrome.runtime.getURL(`index.html#settings${section}`) })
    .catch((cause: unknown) => logger.warn('Could not open settings', { cause }));
}

interface Snoozed {
  id: string;
  text: string;
  until: string;
}

function markSeen(seen: number | null, latest: InboxWidgetEntry[]): void {
  if (seen === null) {
    return;
  }
  markInboxSeen(Math.max(seen, newestReceivedAt(latest))).catch((cause: unknown) => {
    logger.warn('Could not mark the mail seen', { cause });
  });
}

type Load = 'loading' | 'ready' | 'failed';

/** Given only to an unpacked build: reload it without the extensions page, and see what it is. */
export interface LocalBuild {
  reload: () => void;
  label: string;
}

/** What needs attention now: reminders waiting on an answer and each inbox's recent mail. */
export const ToolbarOverview: React.FC<{
  onCapture: () => void;
  localBuild?: LocalBuild;
}> = ({ onCapture, localBuild }) => {
  const prompts = useReminderPromptStore((state) => state.prompts);
  const initializePrompts = useReminderPromptStore((state) => state.initialize);
  const timeFormat = useSettingsStore((state) => state.settings.timeFormat);
  const counts = useSettingsStore((state) => state.settings.inboxCounts);
  const [reminders, setReminderList] = useState<Reminder[]>([]);
  const [entries, setEntries] = useState<InboxWidgetEntry[]>([]);
  const [seenAt, setSeenAt] = useState(0);
  const [inboxLoad, setInboxLoad] = useState<Load>('loading');
  const [promptsLoad, setPromptsLoad] = useState<Load>('loading');
  const [remindersLoad, setRemindersLoad] = useState<Load>('loading');
  const [snoozed, setSnoozed] = useState<Snoozed[]>([]);
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null);
  const [now] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const firstSeen = useRef<number | null>(null);

  const reloadInbox = () => {
    readInboxWidget()
      .then((latest) => {
        setEntries(latest);
        markSeen(firstSeen.current, latest);
      })
      .catch((cause: unknown) => logger.warn('Could not reload the inboxes', { cause }));
  };

  const withReload = (act: ((action: InboxAction) => Promise<void>) | undefined) =>
    act === undefined
      ? undefined
      : async (action: InboxAction) => {
          await act(action);
          reloadInbox();
        };

  const checkNow = () => {
    setChecking(true);
    requestInboxCheck()
      .catch((cause: unknown) => logger.warn('Inbox check from the popup failed', { cause }))
      .finally(() => {
        setChecking(false);
        reloadInbox();
      });
  };
  const finishPendingCheck = useEffectEvent(checkNow);

  useEffect(() => {
    initializePrompts()
      .then(() => setPromptsLoad('ready'))
      .catch((cause: unknown) => {
        logger.error('Could not load reminder prompts', cause);
        setPromptsLoad('failed');
      });
    Promise.all([
      readInboxWidget(),
      readInboxSeenAt().catch((cause: unknown) => {
        logger.warn('Could not read when the mail was last seen', { cause });
        return null;
      }),
    ])
      .then(([latest, seen]) => {
        setEntries(latest);
        setInboxLoad('ready');
        firstSeen.current = seen;
        // Unknown seen time: list the mail without new marks, and record no look.
        setSeenAt(seen ?? Number.POSITIVE_INFINITY);
        markSeen(seen, latest);
        if (latest.some((entry) => entry.status === 'watching' && entry.checking)) {
          finishPendingCheck();
        }
      })
      .catch((cause: unknown) => {
        logger.error('Could not read the inboxes', cause);
        setInboxLoad('failed');
      });
  }, [initializePrompts]);

  // A poll that lands while the popup is open shows without reopening it.
  useEffect(() => {
    const keys = new Set(inboxWidgetSources().map((source) => inboxStateKey(source.id)));
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && Object.keys(changes).some((key) => keys.has(key))) {
        reloadInbox();
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  });

  // A fire moves a recurring reminder's due date, so the prompt only matches a fresh read.
  useEffect(() => {
    let current = true;
    getReminders()
      .then((latest) => {
        if (current) {
          setReminderList(latest);
          setRemindersLoad('ready');
        }
      })
      .catch((cause: unknown) => {
        logger.error('Could not read reminders', cause);
        if (current) {
          setRemindersLoad('failed');
        }
      });
    return () => {
      current = false;
    };
  }, [prompts]);

  const answered = (reminder: Reminder) => (answer: ReminderAnswer) => {
    setFailed((current) => (current?.id === reminder.id ? null : current));
    if (answer.kind === 'snoozed') {
      setSnoozed((list) => [
        ...list.filter((item) => item.id !== reminder.id),
        {
          id: reminder.id,
          text: reminder.text,
          until: new Date(Date.now() + answer.minutes * 60_000).toISOString(),
        },
      ]);
    }
  };

  const due = livePrompts(prompts, reminders);
  const dueIds = new Set(due.map(({ reminder }) => reminder.id));
  const snoozedNow = snoozed.filter((item) => !dueIds.has(item.id));
  const loads = [inboxLoad, promptsLoad, remindersLoad];
  const loadFailed = loads.includes('failed');
  // Seen mail stays listed without its dot: opening one email closes the popup, and the rest
  // must still be there on the next click.
  const inboxes = entries.flatMap((entry) =>
    entry.status === 'watching'
      ? [
          {
            entry,
            unseen: countNewMail([entry], seenAt, counts),
            note: emptyInboxNote(entry, checking),
            address: inboxAddressLabel(entry),
          },
        ]
      : []
  );
  const anyMail = inboxes.some(({ note }) => note === null);
  const anyFirstCheck = checking && inboxes.some(({ entry }) => entry.checking);
  const needsKey = entries.filter((entry) => entry.status === 'not-connected' && entry.reauth);
  const allClear =
    !loads.includes('loading') &&
    !loadFailed &&
    due.length === 0 &&
    snoozedNow.length === 0 &&
    !anyMail &&
    !anyFirstCheck &&
    needsKey.length === 0;

  return (
    <main className="w-[360px] text-primary">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <h1 className="flex items-center gap-2 text-sm font-semibold">
          <img src="/icons/icon-48.png" alt="" className="h-5 w-5" />
          Cuewise
        </h1>
        <div className="flex items-center gap-1">
          {inboxWidgetSources().length > 0 && (
            <button
              type="button"
              onClick={checkNow}
              disabled={checking}
              aria-label="Check for new mail"
              title="Check for new mail"
              className="rounded-md p-1 text-secondary transition-colors hover:bg-surface-variant hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${checking ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={openSettings}
            aria-label="Open Cuewise settings"
            title="Settings"
            className="rounded-md p-1 text-secondary transition-colors hover:bg-surface-variant hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCapture}
            aria-label="Save a concept or quote"
            title="Save a concept or quote"
            className="rounded-md p-1 text-secondary transition-colors hover:bg-surface-variant hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </header>

      {(due.length > 0 || snoozedNow.length > 0) && (
        <section aria-label="Reminders" className="space-y-2 border-b border-border p-3">
          {due.map(({ prompt, reminder }) => (
            <ReminderPromptBody
              key={reminder.id}
              prompt={prompt}
              reminder={reminder}
              onAnswered={answered(reminder)}
              onFailed={(message) => setFailed({ id: reminder.id, message })}
              className="rounded-xl border border-red-400/40 bg-surface-elevated p-3"
            />
          ))}
          {snoozedNow.map((item) => (
            <p key={item.id} className="flex items-center gap-2 px-1 text-xs text-secondary">
              <AlarmClock aria-hidden="true" className="h-3.5 w-3.5 flex-none" />
              <span>
                <span className="font-medium text-primary">{item.text}</span> snoozed until{' '}
                {formatReminderClock(item.until, timeFormat)}
              </span>
            </p>
          ))}
          {failed !== null && dueIds.has(failed.id) && (
            <p role="alert" className="px-1 text-xs text-error">
              {failed.message}
            </p>
          )}
        </section>
      )}

      {loadFailed && (
        <p role="alert" className="border-b border-border px-4 py-2 text-xs text-error">
          Some reminders or mail could not be loaded. Reopen to try again.
        </p>
      )}

      {needsKey.map((entry) => (
        <p key={entry.source.id} className="border-b border-border px-4 py-2 text-xs text-error">
          {entry.source.label} needs reconnecting in Cuewise settings
        </p>
      ))}

      {inboxes.map(({ entry, unseen, note, address }) => (
        <section
          key={entry.source.id}
          aria-labelledby={`inbox-${entry.source.id}`}
          className="border-b border-border py-1 last:border-b-0"
        >
          <h2 id={`inbox-${entry.source.id}`} className="text-xs">
            <a
              href={inboxListUrl(entry)}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${entry.source.label}`}
              className="flex items-baseline gap-1.5 px-3 py-1.5 transition-colors hover:bg-surface-variant focus-visible:bg-surface-variant"
            >
              <InboxProviderLogo
                provider={entry.source.id}
                className="h-3 w-3 flex-none self-center text-secondary"
              />
              <span className="flex-none font-medium text-primary">{entry.source.label}</span>
              <span className="min-w-0 flex-1 truncate text-secondary" title={address.all}>
                {address.label}
              </span>
              {note !== null && <span className="flex-none text-secondary">{note}</span>}
              {unseen.count > 0 && (
                <span className="flex-none text-secondary">{newMailLabel(unseen, counts)}</span>
              )}
            </a>
          </h2>
          {note === null && (
            <ul>
              {entry.emails.slice(0, SHOWN_EACH).map((email) => (
                <EmailRow
                  key={email.id}
                  email={email}
                  unseen={isUnseenEmail(entry, email, seenAt, counts)}
                  onAction={withReload(inboxEmailAction(entry, email))}
                  now={now}
                />
              ))}
            </ul>
          )}
          {entry.emails.length > SHOWN_EACH && (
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
      ))}

      {allClear && (
        <div className="flex flex-col items-center gap-1 px-4 py-8 text-center">
          <CircleCheck aria-hidden="true" className="mb-1 h-6 w-6 text-secondary" />
          <p className="text-sm font-medium">All clear</p>
          <p className="text-xs text-secondary">
            {inboxes.length > 0 ? 'No reminders due' : 'No new mail or reminders due'}
          </p>
        </div>
      )}

      {localBuild !== undefined && (
        <footer className="flex items-center justify-between gap-3 border-t border-border px-4 py-2">
          <span className="truncate font-mono text-xs text-secondary">{localBuild.label}</span>
          <button
            type="button"
            onClick={localBuild.reload}
            className="text-xs text-secondary underline-offset-2 hover:text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            Reload extension
          </button>
        </footer>
      )}
    </main>
  );
};
