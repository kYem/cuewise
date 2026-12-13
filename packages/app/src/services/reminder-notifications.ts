/**
 * Fire→deliver logic and the start-up wake reconcile, shared by every resident host (extension
 * worker, macOS). No React/UI imports: the worker bundle pulls this subpath in on its own.
 */

import {
  describeThrown,
  getNotifier,
  getScheduler,
  isDailyTargetMet,
  logger,
  type NotifyOptions,
  nextReminderDueDate,
  notifyMutated,
  REMINDER_SNOOZE_MINUTES,
  type Reminder,
  recordReminderDone,
  reminderAlarmId,
  reminderIdFromAlarm,
  resolveReminderNotificationAction,
} from '@cuewise/shared';
import {
  getReminders,
  type StorageResult,
  setReminders,
  updateReminders,
  withCollectionLock,
} from '@cuewise/storage';
import { recordHabitTick } from './habit-history';
import { activitySubject, recordReminderActivity } from './reminder-activity';
import { addReminderPrompt, removeReminderPrompt } from './reminder-prompts';

export interface ReminderAlarmReconcile {
  pending: number;
  rearmed: number;
  /** Reminder ids whose wake could not be scheduled. */
  failed: string[];
}

/**
 * Fills the wakes a host lost (chrome.alarms on update, Rust timers on launch). An overdue one
 * arms at its past due date and fires on the next tick — delivered late rather than never.
 */
export async function armMissingReminderAlarms(
  reminders: Reminder[],
  armedAlarmIds: ReadonlySet<string>
): Promise<ReminderAlarmReconcile> {
  const tally: ReminderAlarmReconcile = { pending: 0, rearmed: 0, failed: [] };
  for (const reminder of reminders) {
    if (reminder.completed || reminder.paused) {
      continue;
    }
    if (!reminder.recurring && reminder.notified) {
      continue;
    }
    tally.pending += 1;
    const alarmId = reminderAlarmId(reminder.id);
    if (armedAlarmIds.has(alarmId)) {
      continue;
    }
    try {
      await getScheduler().scheduleAt(alarmId, new Date(reminder.dueDate));
      tally.rearmed += 1;
    } catch (error) {
      logger.error(`Failed to re-arm reminder ${reminder.id}`, error);
      tally.failed.push(reminder.id);
    }
  }
  const failed = tally.failed.length > 0 ? `, failed: ${tally.failed.join(' ')}` : '';
  await recordReminderActivity({
    event: 'reconciled',
    detail: `re-armed ${tally.rearmed} of ${tally.pending} pending${failed}`,
  });
  return tally;
}

// A reminder-prefixed id with no stored reminder: the extension's button handler resolves it to
// dismiss, so Done / Snooze just close the test; a click opens Cuewise like any reminder.
export const REMINDER_TEST_NOTIFICATION_ID = reminderAlarmId('test');

/** The one shape every reminder notification takes, so a test notification is a real preview. */
export function reminderNotification(id: string, body: string): NotifyOptions {
  return {
    id,
    title: '🔔 Reminder',
    body,
    actions: ['Done', 'Snooze 5 min'],
    requireInteraction: true,
  };
}

/**
 * Deliver a reminder's notification when its scheduled wake fires. Looks the reminder up by the
 * alarm id, notifies (with Done/Snooze actions), marks it notified and re-arms the next occurrence
 * of a recurring one. A no-op for non-reminder alarm ids, or reminders that are gone / completed /
 * paused.
 */
export async function handleReminderFire(alarmId: string): Promise<void> {
  const reminderId = reminderIdFromAlarm(alarmId);
  if (reminderId === null) {
    return;
  }

  // Named so the failure entry says which step broke: the one thing a missed fire needs recorded.
  let step = 'lookup';
  let reminder: Reminder | undefined;
  try {
    const reminders = await getReminders();
    reminder = reminders.find((r) => r.id === reminderId);

    if (!reminder) {
      logger.warn(`Reminder ${reminderId} not found`);
      await recordReminderActivity({ event: 'skipped', reminderId, detail: 'not found' });
      return;
    }

    if (reminder.completed) {
      await recordReminderActivity({
        event: 'skipped',
        ...activitySubject(reminder),
        detail: 'completed',
      });
      return;
    }

    // Paused recurring reminders must neither notify nor re-arm.
    if (reminder.recurring && reminder.paused) {
      await recordReminderActivity({
        event: 'skipped',
        ...activitySubject(reminder),
        detail: 'paused',
      });
      return;
    }

    // Not fatal: the alarm is already spent, so stopping here would leave a recurring one unarmed.
    let notifyFailure: string | null = null;
    try {
      await getNotifier().notify(reminderNotification(reminderAlarmId(reminderId), reminder.text));
    } catch (error) {
      logger.error('Could not deliver the reminder notification', error);
      notifyFailure = describeThrown(error);
    }

    // One locked section reading fresh, not the list from before the notify: that round trip is
    // long enough for a pull to land, and every decision below has to be made against what it left.
    step = 'persist';
    let nextDueDate = null as Date | null;
    let leftDueDate = reminder.dueDate;
    let scheduledFor = reminder.dueDate;
    const { result } = await updateReminders((current) =>
      current.map((r) => {
        if (r.id !== reminderId) {
          return r;
        }
        leftDueDate = r.dueDate;
        scheduledFor = r.dueDate;
        // Re-checked here, not from the pre-notify copy: a pull may have paused, completed or
        // re-cadenced this reminder, and advancing it then would undo that and arm a dead wake.
        if (r.recurring && !r.paused && !r.completed) {
          nextDueDate = nextReminderDueDate(r, new Date());
          leftDueDate = nextDueDate.toISOString();
          return { ...r, dueDate: leftDueDate, notified: false, completed: false };
        }
        // An undelivered one-off stays unnotified so the in-page toast still surfaces it.
        return notifyFailure === null ? { ...r, notified: true } : r;
      })
    );
    // setReminders resolves {success:false} on quota rather than throwing, so the catch below
    // never sees it. Arming the next occurrence off an unpersisted advance would double-fire it.
    if (result?.success === false) {
      logger.error('Could not persist the fired reminder', result.error);
      await recordReminderActivity({
        event: 'failed',
        ...activitySubject(reminder),
        detail: 'persist: not persisted',
      });
      return;
    }

    if (nextDueDate !== null) {
      step = 're-arm';
      await getScheduler().scheduleAt(reminderAlarmId(reminderId), nextDueDate);
    }
    const details = [
      ...(notifyFailure === null ? [] : [`notify: ${notifyFailure}`]),
      ...(nextDueDate !== null ? [`next ${nextDueDate.toISOString()}`] : []),
    ];
    // Raised even when the notification failed: then the in-app card is the only prompt left.
    await addReminderPrompt(reminderId, leftDueDate, { scheduledFor });
    await recordReminderActivity({
      event: notifyFailure === null ? 'fired' : 'failed',
      ...activitySubject(reminder),
      ...(details.length > 0 ? { detail: details.join(', ') } : {}),
    });
  } catch (error) {
    logger.error('Error handling reminder fire', error);
    await recordReminderActivity({
      event: 'failed',
      ...(reminder ? activitySubject(reminder) : { reminderId }),
      detail: `${step}: ${describeThrown(error)}`,
    });
  }
}

/** Button indexes shared by the notification and the in-app card. */
export const REMINDER_DONE_BUTTON = 0;
export const REMINDER_SNOOZE_BUTTON = 1;

function subjectOf(reminder: Reminder | undefined, reminderId: string) {
  return reminder ? activitySubject(reminder) : { reminderId };
}

/**
 * Answers a fired reminder from its notification's buttons or the in-app card, so both behave the
 * same. Clears the notification either way; the card's prompt only once the answer was saved.
 * Answers whether it was saved.
 */
export async function respondToReminder(
  reminderId: string,
  buttonIndex: number,
  snoozeMinutes = REMINDER_SNOOZE_MINUTES
): Promise<boolean> {
  let reminder: Reminder | undefined;
  let saved = true;
  try {
    const reminders = await getReminders();
    reminder = reminders.find((r) => r.id === reminderId);
    const action = resolveReminderNotificationAction(
      reminder,
      buttonIndex,
      new Date(),
      snoozeMinutes
    );

    if (action.type === 'complete') {
      const { result } = await updateReminders((current) =>
        current.map((r) => (r.id === reminderId ? { ...r, completed: true } : r))
      );
      // Nothing is armed off this one, so there is no wake to withhold — but a Done click that
      // silently failed to persist would otherwise leave no trace at all.
      if (result?.success === false) {
        saved = false;
        logger.error('Could not persist the completed reminder', result.error);
        await recordReminderActivity({
          event: 'failed',
          ...subjectOf(reminder, reminderId),
          detail: 'done: not persisted',
        });
      } else if (reminder) {
        notifyMutated('reminders', reminderId);
        await recordReminderActivity({ event: 'done', ...activitySubject(reminder) });
      }
    } else if (action.type === 'count') {
      const now = new Date();
      // Decided on the stored copy inside the lock, and written only when it changed: an unchanged
      // reminder re-stamped dirty would outrank a peer's concurrent edit.
      const counted = await withCollectionLock(
        'reminders',
        async (): Promise<{
          reminder: Reminder | null;
          changed: boolean;
          habit: boolean;
          result: StorageResult;
        }> => {
          const current = await getReminders();
          const stored = current.find((r) => r.id === reminderId);
          if (stored === undefined) {
            return { reminder: null, changed: false, habit: false, result: { success: true } };
          }
          const habit = stored.recurring?.frequency === 'interval' && !stored.paused;
          const done = recordReminderDone(stored, now);
          // The fire already armed the next nudge; only a met target moves it to tomorrow.
          const next = isDailyTargetMet(done, now)
            ? { ...done, dueDate: nextReminderDueDate(done, now).toISOString() }
            : done;
          if (next === stored) {
            return { reminder: stored, changed: false, habit, result: { success: true } };
          }
          const result = await setReminders(current.map((r) => (r.id === reminderId ? next : r)));
          return { reminder: next, changed: true, habit, result };
        }
      );
      if (counted.result.success === false) {
        saved = false;
        logger.error('Could not persist the counted reminder', counted.result.error);
        await recordReminderActivity({
          event: 'failed',
          ...subjectOf(reminder, reminderId),
          detail: 'done: not persisted',
        });
      } else if (counted.reminder !== null) {
        if (counted.changed) {
          notifyMutated('reminders', reminderId);
        }
        if (counted.habit) {
          await recordHabitTick(counted.reminder, now);
        }
        if (isDailyTargetMet(counted.reminder, now)) {
          await getScheduler().scheduleAt(
            reminderAlarmId(reminderId),
            new Date(counted.reminder.dueDate)
          );
        }
        await recordReminderActivity({ event: 'done', ...activitySubject(counted.reminder) });
      }
    } else if (action.type === 'snooze') {
      const { result } = await updateReminders((current) =>
        current.map((r) =>
          r.id === reminderId
            ? { ...r, dueDate: action.dueDate, notified: false, completed: false }
            : r
        )
      );
      // Arming a wake for a dueDate that never persisted fires the reminder at the snoozed time
      // against its still-overdue stored copy, which notifies all over again.
      if (result?.success === false) {
        saved = false;
        logger.error('Could not persist the snoozed reminder', result.error);
        await recordReminderActivity({
          event: 'failed',
          ...subjectOf(reminder, reminderId),
          detail: 'snooze: not persisted',
        });
      } else {
        notifyMutated('reminders', reminderId);
        await getScheduler().scheduleAt(reminderAlarmId(reminderId), new Date(action.dueDate));
        if (reminder) {
          await recordReminderActivity({
            event: 'snoozed',
            ...activitySubject(reminder),
            detail: `until ${action.dueDate}`,
          });
        }
      }
    }

    await getNotifier().clear(reminderAlarmId(reminderId));
    // Kept on a failed save, so the card is still there to answer again.
    if (saved) {
      await removeReminderPrompt(reminderId);
    }
    return saved;
  } catch (error) {
    logger.error('Error answering a reminder', error);
    await recordReminderActivity({
      event: 'failed',
      ...subjectOf(reminder, reminderId),
      detail: `button ${buttonIndex}: ${describeThrown(error)}`,
    });
    return false;
  }
}
