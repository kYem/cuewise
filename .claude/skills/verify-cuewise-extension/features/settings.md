# Settings

The gear (top right) opens Settings: sections in a side nav and a search box that filters every setting.

## Sub-features

- `settings.open`: the modal opens from the gear or the `s` shortcut.
- `settings.search`: typing filters to matching rows; no match shows "No settings match “…”", and Clear search resets.
- `settings.host-sections`: Account & Sync (pinned at the foot of the nav) needs a sync build; Integrations (Notion) needs the sync URL and `VITE_NOTION_CLIENT_ID`; Inbox appears when Resend (sync build) or Gmail (flag plus OAuth client) is available.
- `settings.account-rows`: signed out, Notion and Resend rows read "Needs a Cuewise account." with a "Sign in…" button that opens Account & Sync and offers "Back to <service>".

## How to get to it (user POV)

- Gear button (top right, titled "Menu"), then the Settings item.

## Driving it with drive.mts

Preconditions: fresh profile; for the account sections, a build whose `.env` sets `VITE_SYNC_API_BASE_URL`.

- Open: `openSettings(page)` from the journey context (Menu, then the exact `Settings` menu item); it returns the `Settings` dialog.
- Search: `getByRole('textbox', { name: 'Search settings' })`. Journey: `settings-search`.
- Sections: `getByRole('navigation', { name: 'Settings sections' })`. Journey: `settings-tour` shoots several.
- Account & Sync signed out: `cloud-sync-signed-out` (sign-in panel, device name), `account-sections` (the "Connect …" line names only this build's services; switch knobs in a glass dialog).
- Sign-in entry points: `sync-sign-in-entry` clicks the welcome's "Sign in to sync" and the menu's signed-out row; both land on Account & Sync (needs the sync build).
- Account rows: `inbox-signed-out` clicks "Sign in to connect Resend" and lands on the Account & Sync heading.

## Gotchas

- The page renders two `Menu` buttons and two menus; the first sits outside the viewport, so take `.last()`.
- Connect Gmail opens Chrome's permission prompt, which headless Chrome never answers, so the button stays disabled. Prove the disconnected rows only (`inbox-rows`, built with `VITE_GMAIL_INBOX=true` and any `VITE_GOOGLE_OAUTH_CLIENT_ID`).
- Signing in needs Google's sign-in window, which this headless harness can't complete; prove the signed-out state only.
