# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Knowledge workers and students on desktop Chromium browsers who open many tabs a day. They want each new tab to point them at today's work and help them keep what they read, without another account or subscription.

## Product Purpose

Cuewise is a new-tab extension (Chrome, Edge, Brave and other Chromium browsers) that turns every new tab into a calm place to start: today's goals, a Pomodoro timer, reminders, and concept cards that come back for review on a spaced-repetition schedule. Success for the website is a desktop visitor installing it from the Chrome Web Store.

## Positioning

Everything is free and private: no paid tier, no account, local-first storage, no analytics or tracking, open source with signed releases, and Cloud Sync that is off by default and end-to-end encrypted. Neighbouring new-tab extensions (Momentum and others) gate features behind a subscription or an account.

## Operating Context

- Visitors judge the product from the homepage's live demo: the released extension running in an iframe with seeded sample data (`demo.lock.json`, `public/scripts/demo-seed.js`).
- Comparison pages (`cuewise-vs-*`, `momentum-alternatives`) catch visitors who already use another new-tab extension.
- Installing requires a desktop Chromium browser; phone visitors cannot install it.

## Capabilities and Constraints

- Features: Today's Focus goals, Pomodoro with soundscapes, Focus mode, concept cards (spaced repetition, ten starter packs), Capture from any page, reminders and habits, quotes and collections, Insights, themes (Glass, Purple, Forest, Rose), widgets, command palette, optional Google Calendar, weather, and E2E-encrypted Cloud Sync.
- Not supported: Firefox, Safari, languages other than English, custom CSS, clock faces, video backgrounds.
- Site: Astro static site on Cloudflare Pages (project `cuewise`).

## Brand Commitments

- Name: Cuewise. Voice: warm, calm coach; second person; short concrete lines.
- Honesty is the brand strategy: marketing shows only real extension UI and claims verified against the code; the closing install button states which browsers and languages work, and what is not there yet.

## Evidence on Hand

- The live demo of the released extension, and real screenshots in `src/assets`.
- Chrome Web Store listing (rating and user count may be shown, as they currently stand on the listing).
- Public GitHub repository (github.com/kYem/cuewise) with signed releases; star count may be shown as it currently stands.
- No testimonials, press or customer logos exist. Never fabricate them.

## Product Principles

1. Show the real product; never a mockup.
2. Free and private is the reason to switch; say it plainly once, not on every section.
3. Calm over busy: one strong element per view, nothing in the way.
4. Be honest about fit, including what Cuewise does not do.
