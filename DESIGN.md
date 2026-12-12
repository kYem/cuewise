# Design rules

Tokens and brand: `.claude/skills/cuewise-design`.

Copy before inventing: popover and list → `InboxWidget`, settings row → `settings/ResendInboxRow`.

## Layout

- A popover or list with one group names it in the header (e.g. "Resend hello@example.app") and drops the group heading, so the popover doesn't repeat itself.
- A `SettingRow`'s actions sit on its right, never under the description, so actions line up down the page; extra content goes below the whole row.
- A popover whose trigger scales on hover anchors to a non-animating wrapper, so it never shifts.

## Content

- Show a connected account's address beside the provider name; a user may have several.
- A bare email sender: name part at full weight, `@domain` in `text-xs font-normal text-secondary`.
- Cut long addresses in the middle, add the year to dates from another year, italicise stand-ins like "(no subject)", fade a list's bottom edge while rows hide below.
- Picker and menu help is one short phrase (test-capped at 40 characters) so menus scan at a glance.
- A label showing a setting's value (e.g. "Top left") is the control that changes it.
