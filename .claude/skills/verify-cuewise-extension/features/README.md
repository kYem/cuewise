# Cuewise extension verification map

The maintained recipes for proving extension features work. Each file follows the same four sections: Sub-features, How to get to it (user POV), Driving it with drive.mts, Gotchas.

## Baseline

- `scripts/build.sh`, then `scripts/doctor.sh` reports `doctor: OK`.
- Every journey starts from a fresh profile: no goals, no reminders, no sync, the welcome dialog shown once.
- Never drive the user's own Chrome or `apps/browser-extension/dist`.

## Features

| Feature | File | Journey |
|---|---|---|
| Today's goals on the new tab | [goals.md](goals.md) | `goals` |
| Reminders and their notifications | [reminders.md](reminders.md) | none yet |
| Capture from a web page | [capture.md](capture.md) | none yet |
| Settings and its search | [settings.md](settings.md) | `inbox-signed-out`, `account-sections` |
| Inbox: Settings rows and the new-tab widget | [inbox.md](inbox.md) | `inbox-rows`, `inbox-widget`, `inbox-worst` |
| Recall card on the new tab (reveal, grade, details) | none | `recall-card` |
