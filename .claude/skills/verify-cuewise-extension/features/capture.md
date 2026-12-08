# Capture from a web page

Selecting text on a page and choosing Cuewise › Save as concept (or Save as quote) opens the popup with the card being saved; Save stores it as a concept card or a custom quote, and an open new tab shows it without reloading.

## Sub-features

- `capture.concept`: save a term and definition with its source page.
- `capture.quote`: save a quote with author and page.
- `capture.entry`: the toolbar icon or Alt+Shift+C captures the active tab's selection; the popup overview's "Save a concept or quote" button opens an empty form, and Back discards the draft.

## How to get to it (user POV)

- Right-click selected text, then the "Cuewise" menu and "Save as concept" or "Save as quote". This opens the action popup, or a separate `popup.html` window when Chrome refuses `openPopup()`.

## Driving it with drive.mts

Preconditions: fresh profile.

- Journey: `node scripts/drive.mts capture` saves a concept and a quote and checks storage and the open `#concepts` tab.
- Seed the draft the context-menu click would leave: `session.worker.evaluate(v => chrome.storage.session.set({ captureDraft: v }), draft)` with `{ kind: 'concept' | 'quote', text, pageUrl, pageTitle }`. Retry until the worker has storage.
- Seed first: without a draft that has text, `popup.html` opens the overview, not the form (see `inbox.md`). Then open `chrome-extension://<id>/popup.html` in a new page. `getByLabel('Term')` is focused; Save turns into `getByRole('button', { name: 'Saved' })`.
- Prove: `stored('conceptCards')` or `stored('customQuotes')` has the entry, `chrome.storage.session.captureDraft` is cleared, and an open `index.html#concepts` tab shows the term.
- Reference spec: `apps/browser-extension/e2e/capture.spec.ts`.

## Gotchas

- The native context menu can't be clicked by automation; seeding the draft is the accepted stand-in, and the menu handler has its own unit test.
- Quotes are stored under `customQuotes`, not `quotes`.
- As the real toolbar popup, a seeded draft is reused only when its `tabId` matches the active tab; opening `popup.html` as a page doesn't need it.
