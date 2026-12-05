# Reminders

The bell (bottom right) lists reminders; a reminder fires a Chrome notification at its time from the service worker, even with no tab open, and Done/Snooze answer it.

## Sub-features

- `reminders.add`: add a one-off reminder from the bell panel.
- `reminders.fire`: the alarm fires and the worker notifies.
- `reminders.respond`: Done or Snooze 5 min from the notification or the in-app card.

## How to get to it (user POV)

- Bell button, "N reminders. Click to expand", then "Add reminder", then "Custom".
- The notification itself, outside the page.

## Driving it with drive.mts

Preconditions: fresh profile.

- Add: `addReminderFromPage(page, text, seconds)` from the harness. `findReminderId(session.worker, text)` returns its id.
- Fire: `waitForEvent(session.worker, id, 'fired', 20_000)` reads the `reminderActivity` log; `'notified'` follows when the notification was created.
- Reference specs: `apps/browser-extension/e2e/reminder-lifecycle.spec.ts` (prints the activity trace) and `reminder-alarms-survive-update.spec.ts`.

## Gotchas

- Headless Chrome creates the notification but shows nothing; prove it through `reminderActivity`, not a screenshot.
- Chrome enforces a minimum alarm delay; schedule at least 10 seconds out.
