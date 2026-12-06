# Capture from a web page

Selecting text on a page and choosing Save to Cuewise opens the popup with the card being saved; Save stores it as a concept card or a custom quote, and an open new tab shows it without reloading.

## Sub-features

- `capture.concept`: save a term and definition with its source page.
- `capture.quote`: save a quote with author and page.

## How to get to it (user POV)

- Right-click selected text, then "Save to Cuewise" (context menu), which opens `popup.html`.

## Driving it with drive.mts

Preconditions: fresh profile.

- Seed the draft the context-menu click would leave: `session.worker.evaluate(v => chrome.storage.session.set({ captureDraft: v }), draft)` with `{ kind: 'concept', text, pageUrl, pageTitle }`. Retry until the worker has storage.
- Seed the draft first: without one that has text, `popup.html` opens the overview, not the form (see `inbox.md`). Then open `chrome-extension://<id>/popup.html` in a new page. Edit `getByLabel('Term')`, click `getByRole('button', { name: 'Save' })`; it turns to `Saved`.
- Prove: `stored('conceptCards')` (or `quotes`) has the entry, `chrome.storage.session.captureDraft` is cleared, and an open `index.html#concepts` tab shows the term.
- Reference spec: `apps/browser-extension/e2e/capture.spec.ts`.

## Gotchas

- The native context menu can't be clicked by automation; seeding the draft is the accepted stand-in, and the menu handler has its own unit test.
