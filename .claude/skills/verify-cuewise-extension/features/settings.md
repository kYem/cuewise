# Settings

The gear (top right) opens Settings: sections in a side nav and a search box that filters every setting.

## Sub-features

- `settings.open`: the modal opens on the gear.
- `settings.search`: typing filters to matching rows.
- `settings.sync-sections`: Cloud Sync and Inbox appear only in a build with `VITE_SYNC_API_BASE_URL` set.

## How to get to it (user POV)

- Gear button, top right of the new tab.

## Driving it with drive.mts

Preconditions: fresh profile; for the sync sections, a build whose `.env` sets the sync URL (check `manifest.json` has the `idle` permission).

- Open: click the gear, then expect `getByRole('dialog', { name: 'Settings' })`.
- Search: fill `getByPlaceholder('Search settings…')` and expect a matching row.
- Sections: `getByRole('navigation', { name: 'Settings sections' })` lists the sections; Inbox and Cloud Sync appear only on a sync build.

## Gotchas

- Signing in to Cloud Sync needs Google's sign-in window, which this headless harness can't complete; prove the signed-out state only.
