---
name: verify-cuewise-extension
description: Drive the real Cuewise Chrome extension (new-tab page, popup, service worker) in a headless Chrome and capture proof that a change works for a user. Use after changing anything the extension shows or does, before calling it done.
---

# Verify the Cuewise extension

The primary surface is the Chrome extension in `apps/browser-extension`: the new-tab page (`index.html`), the toolbar popup (`popup.html`: due reminders and new mail, or the capture form when a draft has text) and the background service worker. Other surfaces have their own harnesses and are not covered here: the macOS app (`apps/macos/e2e`, WebKit against the Vite build), the website (`apps/website/e2e`) and the API (`apps/api` vitest in the Workers runtime).

Each run uses its own scratch build and a fresh temp Chrome profile, so runs never touch the user's `dist/` or their Chrome. Two runs can go side by side, but they share the scratch build, so don't rebuild while another run drives.

## Launch

```sh
.claude/skills/verify-cuewise-extension/scripts/build.sh      # vite build into $TMPDIR/cuewise-verify/ext; prints the dir
```

- Builds with the developer's `apps/browser-extension/.env`, so a sync build if they set one. Nothing here signs in, so sync stays off in the fresh profile.
- A flagged feature needs its flag on `build.sh`, e.g. `VITE_GMAIL_INBOX=true build.sh`. `drive.mts` ignores env, so a missing flag hides the feature and the journey can still pass.
- Never run `pnpm build` for verification: it overwrites `dist/`, which the user loads as their own unpacked extension.
- Ready means `drive.mts` got the service worker and the new-tab page rendered; there is no server to wait for.

## Doctor

```sh
.claude/skills/verify-cuewise-extension/scripts/doctor.sh
```

Read-only. It checks the build exists and isn't older than the last commit, Playwright and its Chromium are installed, and no Chrome from an earlier run still holds a temp profile. Run it first whenever a drive fails strangely.

## Drive

```sh
node .claude/skills/verify-cuewise-extension/scripts/drive.mts <journey>   # e.g. goals
```

`drive.mts` launches Chromium (new headless mode; the headless shell can't load extensions) with the scratch build and a temp profile, runs `scripts/journeys/<journey>.mts`, writes evidence, closes Chrome, and deletes the profile. It prints `PASS`/`FAIL` and the evidence dir, and exits 0/1.

A journey exports `run(ctx)`. `ctx` gives:
- `session` (`context`, `worker`, `extensionId`) from `apps/browser-extension/e2e/extension-harness.ts`;
- `openNewTab(session)`, which also closes the first-visit welcome with `Done`;
- `expect` from Playwright;
- `shot(page, step)`, a screenshot taken after animations settle;
- `record(page)`, a video of `page` until the journey ends;
- `stored(key)`, a `chrome.storage.local` read through the service worker.

Import other harness helpers (`addReminderFromPage`, `findReminderId`, `waitForEvent`, `readActivity`) from `../../../../../apps/browser-extension/e2e/extension-harness.ts`. Never import `@playwright/test` in a journey: the skill folder has no `node_modules`, so use `ctx.expect` and `import type` only.

Use accessible names, as `features/` lists them. Pages: `chrome-extension://<id>/index.html` (hash routes such as `#concepts`) and `popup.html`.

## Evidence

Each run writes `$TMPDIR/cuewise-verify/evidence/<journey>-<time>/`: numbered screenshots plus `journey.json` with the result or error. Proof standards:
- Act through the UI a user touches. Read storage only to confirm the side effect, never to cause it. The exception is a native context-menu click, which can't be automated; seed `chrome.storage.session.captureDraft` instead, as `e2e/capture.spec.ts` does.
- Shoot the action and the resulting state, and show the result survives a reload when it's stored.
- For alarms and notifications, prove the service-worker side through `reminderActivity`; headless Chrome shows no OS notifications.

## Before and after video

```sh
build.sh <before-dir>      # in a checkout of the base branch
build.sh <after-dir>       # in a checkout of yours
node compare.mts <journey> <before-dir> <after-dir>
```

All three live in `scripts/`. `compare.mts` runs a journey that calls `record(page)` against both builds and joins the videos into one labelled `before-after.mp4` (needs `ffmpeg`). The journey must pass on both builds, so show the difference and leave assertions about it out. Both runs show the same photo and quote. Record on Glass, the default theme, so don't set one, and seed believable everyday data (real-sounding tasks, weekday sessions). Look at the video, then publish it from its folder, with a `report.md` that references `./before-after.mp4`:

```sh
gh pr-artifact publish <pr> --name "UI walkthrough" --body-file report.md --attach ./before-after.mp4
```

## Cleanup

```sh
.claude/skills/verify-cuewise-extension/scripts/cleanup.sh
```

Removes the scratch build and any temp profile no Chrome still holds. Evidence stays. Never `pkill Chrome`: the user's own browser runs alongside.

## Feature map

`features/README.md` indexes the user-facing features with recipes. Drive every entry point a change touches, not just the convenient one.
