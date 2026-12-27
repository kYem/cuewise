# Design rules

Tokens and brand: `.claude/skills/cuewise-design`.

Copy before inventing: popover and list → `packages/app/src/components/InboxWidget.tsx`, settings row → `packages/app/src/components/settings/ResendInboxRow.tsx`.

## Layout

- A popover or list with one group names it in the header (e.g. "Resend hello@example.app") and drops the group heading, so the popover doesn't repeat itself.
- A `SettingRow`'s actions sit on its right, never under the description, so actions line up down the page; extra content goes below the whole row.
- A popover whose trigger scales on hover anchors to a non-animating wrapper, so it never shifts.

## Content

- Show a connected account's address beside the provider name; a user may have several.
- A bare email sender: name part at full weight, `@domain` in `text-xs font-normal text-secondary`.
- Cut long addresses in the middle, add the year to dates from another year, italicise stand-ins like "(no subject)", fade a list's bottom edge while rows hide below.
- Picker and menu help is one short phrase (test-capped at 40 characters) so menus scan at a glance.
- Show stats about the user's own work, not passive counts such as quotes viewed, and give one a sublabel only when that adds a fact the label doesn't.
- No sparkle icons; pick one that says what the thing is.
- A label showing a setting's value (e.g. "Top left") is the control that changes it.

## States

- Anything that loads or syncs gets words for each state it can be in before it ships: first check, empty, failed, offline, signed out and access refused. "Not checked yet" is not "No new mail".
- An action with a delay or an undo still finishes when its tab closes, and a second open tab shows the result.
- Pulse only while something is loading. A label, icon or control shows running, playing and paused; due gets a still glow. The only looping mark is the bars on a playing playlist tile.

## Text over a photo

- In Glass, `text-secondary` and `text-tertiary` wash out directly on the background. Use `photo-text` on the block, and `text-photo-secondary` inside a `photo-chip` for small text (see `ConceptCardDisplay`).
- Check new surfaces in Glass over a near-white photo with dim at 0, not only the day's photo.
- Run `pnpm photos:check <photo id>` before adding a photo to the catalog; it fails on one too bright for the text over it.
