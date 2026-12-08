# Reminders

The bell (bottom right) lists reminders; a reminder fires a Chrome notification at its time from the service worker, even with no tab open, and the new tab shows a card for it.

## Sub-features

- `reminders.add`: add a one-off reminder from the bell panel.
- `reminders.fire`: the alarm fires and the worker notifies.
- `reminders.respond`: the notification offers Done and Snooze 5 min; the in-app card offers Done, Snooze 5/15/30 minutes and Dismiss.

## How to get to it (user POV)

- Bell button, "N reminders. Click to expand", then "Add reminder", then the "Custom" tab (the dialog opens on Templates).
- The notification itself, outside the page.

## Driving it with drive.mts

Preconditions: fresh profile.

- Journey: `node scripts/drive.mts reminders` adds one, waits for it to fire, and snoozes it from the card.
- Add: `addReminderFromPage(page, text, seconds)` from the harness. `findReminderId(session.worker, text)` returns its id.
- Fire: `waitForEvent(session.worker, id, 'fired', 30_000)` reads the `reminderActivity` log (`failed` if the notification threw). Other events: `armed`, `snoozed`, `done`, `cancelled`, `reconciled`.
- Card: after a reload, `getByRole('region', { name: text })`; its snooze buttons are named `Snooze 5 minutes` and so on.
- Reference specs: `apps/browser-extension/e2e/reminder-lifecycle.spec.ts` (prints the activity trace), `reminder-prompt-card.spec.ts` and `reminder-alarms-survive-update.spec.ts`.

## Gotchas

- Headless Chrome creates the notification but shows nothing; prove it through `reminderActivity`, not a screenshot.
- Unpacked extensions have no 30-second alarm clamp, so a reminder a few seconds out fires.
