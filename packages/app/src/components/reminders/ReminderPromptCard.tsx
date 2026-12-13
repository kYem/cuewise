import { formatReminderCadence, logger, type Reminder } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { format, parseISO } from 'date-fns';
import { BellRing, Check, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTabVisible } from '../../hooks/useTabVisible';
import {
  REMINDER_DONE_BUTTON,
  REMINDER_SNOOZE_BUTTON,
  respondToReminder,
} from '../../services/reminder-notifications';
import {
  promptDueAt,
  promptIsLive,
  type ReminderPrompt,
  removeReminderPrompt,
} from '../../services/reminder-prompts';
import { useReminderPromptStore } from '../../stores/reminder-prompt-store';
import { useReminderStore } from '../../stores/reminder-store';
import { useSettingsStore } from '../../stores/settings-store';
import { useToastStore } from '../../stores/toast-store';
import { ReminderSnoozeRow } from './atoms';
import { REMINDER_STATE_STYLES } from './reminder-state-styles';

export interface LivePrompt {
  prompt: ReminderPrompt;
  reminder: Reminder;
}

/** Prompts whose reminder still waits on an answer, in the order they fired. */
export function livePrompts(prompts: ReminderPrompt[], reminders: Reminder[]): LivePrompt[] {
  return prompts.flatMap((prompt) => {
    const reminder = reminders.find((r) => r.id === prompt.reminderId);
    return reminder !== undefined && promptIsLive(prompt, reminder) ? [{ prompt, reminder }] : [];
  });
}

export type ReminderAnswer = { kind: 'done' | 'dismissed' } | { kind: 'snoozed'; minutes: number };

const REMINDER_NOT_SAVED = 'Could not update the reminder. Please try again.';

const FRESH_WINDOW_MS = 2 * 60 * 1000;

/** Came due while this page was open or just before it opened, rather than while the user was away. */
export function firedFresh(prompt: ReminderPrompt, pageOpenedAt: number): boolean {
  return Date.parse(promptDueAt(prompt)) >= pageOpenedAt - FRESH_WINDOW_MS;
}

interface ReminderPromptBodyProps extends LivePrompt {
  className?: string;
  missed?: boolean;
  onAnswered?: (answer: ReminderAnswer) => void;
  onFailed?: (message: string) => void;
}

export function ReminderPromptBody({
  prompt,
  reminder,
  className,
  missed = false,
  onAnswered,
  onFailed = (message) => useToastStore.getState().error(message),
}: ReminderPromptBodyProps) {
  const timeFormat = useSettingsStore((state) => state.settings.timeFormat);
  const [answering, setAnswering] = useState(false);
  const textId = useId();

  // A failed save keeps the prompt, so the card stays to be answered again.
  const answer = async (result: ReminderAnswer, reply: () => Promise<boolean>) => {
    setAnswering(true);
    try {
      if (await reply()) {
        onAnswered?.(result);
      } else {
        onFailed(REMINDER_NOT_SAVED);
      }
    } finally {
      setAnswering(false);
    }
  };
  const dismiss = () => answer({ kind: 'dismissed' }, () => removeReminderPrompt(reminder.id));
  const dueAt = format(parseISO(promptDueAt(prompt)), timeFormat === '24h' ? 'HH:mm' : 'h:mm a');
  const cadence = reminder.recurring ? formatReminderCadence(reminder.recurring) : null;
  const styles = REMINDER_STATE_STYLES[missed ? 'upcoming' : 'notified'];

  return (
    <section
      aria-labelledby={textId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          // Kept from the modal listening on document, which would close as well.
          event.stopPropagation();
          dismiss().catch((error: unknown) =>
            logger.error('Could not dismiss the reminder', error)
          );
        }
      }}
      className={className}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'w-8 h-8 flex-none inline-flex items-center justify-center rounded-lg border',
            styles.bg,
            styles.border,
            styles.text
          )}
        >
          <BellRing className="w-4 h-4" />
        </span>
        <div role="alert" className="flex-1 min-w-0">
          <p id={textId} className="text-base font-medium text-primary break-words">
            {reminder.text}
          </p>
          <p className="text-xs text-secondary mt-0.5">
            {missed ? 'Missed · ' : ''}
            {dueAt}
            {cadence !== null ? ` · ${cadence}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          disabled={answering}
          aria-label="Dismiss reminder"
          title="Dismiss"
          className="flex-none p-1 rounded-full text-tertiary hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div
        className={cn('mt-3 pt-3 border-t flex items-center justify-between gap-2', styles.border)}
      >
        <ReminderSnoozeRow
          state={missed ? 'upcoming' : 'notified'}
          disabled={answering}
          onSnooze={(minutes) =>
            answer({ kind: 'snoozed', minutes }, () =>
              respondToReminder(reminder.id, REMINDER_SNOOZE_BUTTON, minutes)
            )
          }
        />
        <button
          type="button"
          onClick={() =>
            answer({ kind: 'done' }, () => respondToReminder(reminder.id, REMINDER_DONE_BUTTON))
          }
          disabled={answering}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-primary-fill text-on-primary-fill hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <Check className="w-3.5 h-3.5" />
          Done
        </button>
      </div>
    </section>
  );
}

interface ReminderPromptCardProps {
  /** Tailwind `right-*` class matching the bell's, which moves when the theme switcher shows. */
  rightPosition?: string;
  /**
   * An open bell panel lists a fired one-off under Needs response, so its card steps aside. A
   * recurring one has already moved to its next occurrence there, so its card stays.
   */
  panelOpen?: boolean;
}

/**
 * The fired reminder, answered in place. Only a visible tab shows it, so background tabs never
 * stack a card each; answering anywhere clears the prompt every tab is watching.
 */
export function ReminderPromptCard({
  rightPosition = 'right-4',
  panelOpen = false,
}: ReminderPromptCardProps) {
  const prompts = useReminderPromptStore((state) => state.prompts);
  const initialize = useReminderPromptStore((state) => state.initialize);
  const reminders = useReminderStore((state) => state.reminders);
  const visible = useTabVisible();
  const [pageOpenedAt] = useState(Date.now);

  useEffect(() => {
    initialize().catch((error) => logger.error('Could not load reminder prompts', error));
  }, [initialize]);

  const shown = livePrompts(prompts, reminders).find(
    ({ prompt, reminder }) =>
      reminder.recurring?.frequency !== 'interval' || firedFresh(prompt, pageOpenedAt)
  );
  if (!visible || shown === undefined) {
    return null;
  }
  if (panelOpen && !shown.reminder.recurring) {
    return null;
  }
  const fresh = firedFresh(shown.prompt, pageOpenedAt);
  return (
    <ReminderPromptBody
      {...shown}
      missed={!fresh}
      className={cn(
        'fixed bottom-20 z-[60] w-96 max-w-[calc(100vw-2rem)] rounded-2xl border-2 p-4 shadow-2xl',
        'reminder-alert bg-surface-elevated backdrop-blur-xl',
        fresh
          ? 'border-red-400/40 animate-slide-up reminder-glow-pulse'
          : 'border-border animate-fade-in',
        rightPosition
      )}
    />
  );
}
