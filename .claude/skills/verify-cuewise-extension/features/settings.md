# Settings

The gear (top right) opens Settings: sections in a side nav and a search box that filters every setting.

## Sub-features

- `settings.open`: the modal opens on the gear.
- `settings.search`: typing filters to matching rows.
- `settings.sync-sections`: Cloud Sync and Inbox appear only in a build with `VITE_SYNC_API_BASE_URL` set.

## How to get to it (user POV)

- Gear button (top right, titled "Menu"), then the Settings item.

## Driving it with drive.mts

Preconditions: fresh profile; for the sync sections, a build whose `.env` sets the sync URL (check `manifest.json` has the `idle` permission).

- Open: `getByRole('button', { name: 'Menu' }).last()`, then `getByRole('menuitem', { name: 'Settings' }).last()`; expect `getByRole('dialog', { name: 'Settings' })`.
- Inbox: click `Inbox` in the section nav; signed out it reads "Turn on Cloud Sync to connect Resend." Journey: `node scripts/drive.mts inbox-signed-out <ext-dir>`.
- Search: fill `getByPlaceholder('Search settings…')` and expect a matching row.
- Sections: `getByRole('navigation', { name: 'Settings sections' })` lists the sections; Inbox and Cloud Sync appear only on a sync build.

## Gotchas

- The page renders two `Menu` buttons and two menus; the first sits outside the viewport, so take `.last()`.
- Connect Gmail opens Chrome's permission prompt, which headless Chrome never answers, so the button stays disabled. Prove the disconnected rows only (`inbox-rows`, built with `VITE_GMAIL_INBOX=true` and any `VITE_GOOGLE_OAUTH_CLIENT_ID`).
- Signing in to Cloud Sync needs Google's sign-in window, which this headless harness can't complete; prove the signed-out state only.
