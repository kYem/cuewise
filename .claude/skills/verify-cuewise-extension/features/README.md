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
| Reminders and their notifications | [reminders.md](reminders.md) | specs only |
| Capture from a web page | [capture.md](capture.md) | specs only |
| Settings, its search and Account & Sync | [settings.md](settings.md) | `settings-search`, `settings-tour`, `cloud-sync-signed-out`, `account-sections`, `inbox-signed-out`, `sync-sign-in-entry` |
| Inbox: Settings rows, the new-tab widget and the toolbar popup | [inbox.md](inbox.md) | `inbox-rows`, `inbox-widget`, `inbox-worst` |
| Recall card on the new tab (reveal, grade, details) | [recall.md](recall.md) | `recall-card`, `break-recall` |
| Quotes page and the new-tab quote | [quotes.md](quotes.md) | `quotes-flows`, `quotes-critique`, `quotes-theme` |
| Drawn backgrounds and the glass theme | [backgrounds.md](backgrounds.md) | `drawn-background` |
| Weather widget location | [weather.md](weather.md) | `weather-location` |
| Widget corners: Home screen toggles and the widget picker (Inbox needs the Gmail flags) | [widget-corners.md](widget-corners.md) | `widget-corners` |
