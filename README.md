# Cuewise

**A calm new tab.** Motivational quotes, daily goals, a Pomodoro timer, and productivity insights — every time you open a tab.

[**Install from the Chrome Web Store**](https://chromewebstore.google.com/detail/cuewise/abjkbnhoepcnmbabflkedbapbldnpkbf) · [cuewise.app](https://cuewise.app) · [Releases](https://github.com/kYem/cuewise/releases)

![A Cuewise new tab: three goals for today and a quote over a photo](https://assets.cuewise.app/website/shots/demo/today-8cba8424b3.webp)

---

## Privacy first

Cuewise is open source and local-first. Your goals, quotes, sessions, and settings live on your device.

- **Your data stays on your device by default.** Five features can send or fetch data, and each is off until you turn it on: end-to-end encrypted Cloud Sync, the Google Calendar agenda, Notion tasks, Resend inbox notifications, and the Weather widget.
- **Background photos come from Unsplash.** The default Glass theme and Focus mode load them from its image CDN, which sees your IP address and browser, and nothing about your goals or quotes.
- **Cloud Sync is end-to-end encrypted.** Your data is encrypted on your device before it is sent. The server stores ciphertext it cannot read.
- **No analytics, no telemetry, no third-party trackers.** There is no tracking code in this repository.
- **Eight permissions at install:**
  - `storage`, `notifications` and `alarms` for your data, reminders and the timer.
  - `contextMenus`, `activeTab` and `scripting` for saving a selection. Cuewise reads the URL, title and selected text of the one tab you're on, only when you save, and keeps only the item you save.
  - `idle` and `offscreen` for inbox notifications: checking less often while you're away, and playing the chime.
- **Site access at install:** `images.unsplash.com` for photos and `cuewise.app` for weather, sync and the YouTube player.
- **Google access is optional.** The `identity` permission is requested only if you connect Calendar or sign in, which Sync, Notion and Resend need.

Full details in the [privacy policy](https://cuewise.app/privacy/).

## What it does

**Quotes** — 100 curated quotes across 10 categories, plus your own. Favourite, hide, browse history, track what you return to.

**Goals** — Today's focus with visual progress. Full history by date, filters, and one-click transfer of unfinished goals to tomorrow.

**Pomodoro** — Classic 25/5/15, fully adjustable. Ambient soundscapes, session history, and heatmaps of your most productive hours. A sticky widget keeps the timer reachable from any page.

**Focus mode** — Full-screen timer over a background image, with your quote underneath.

**Concepts** — Spaced-repetition cards for things you're learning, graded as you review them.

**Insights** — Streaks, daily/weekly/monthly trends, completion charts. Export everything as JSON or CSV.

**Reminders** — Scheduled and recurring, with browser notifications and snooze.

**Also** — Weather widget, quick links, an optional Google Calendar agenda, tasks from a Notion table, Resend inbox notifications, and optional end-to-end encrypted sync across devices.

**Make it yours** — Light/dark/auto, four colour themes (Purple, Forest, Rose, and the signature Glass), and three density modes.

## Platforms

| Platform | Status |
|---|---|
| Chrome, Edge and Brave extension | Live on the Chrome Web Store |
| macOS (Tauri) | Apple Silicon `.dmg` on the [Releases page](https://github.com/kYem/cuewise/releases/latest); not notarized by Apple yet, so macOS warns when you first open it |
| Web, mobile | Planned |

## Getting started

**Prerequisites:** Node >= 24, pnpm >= 8, a Chromium browser.

```bash
git clone https://github.com/kYem/cuewise.git
cd cuewise
pnpm install
pnpm --filter @cuewise/browser-extension build
```

Then load it in Chrome:

1. Open `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked** and select `apps/browser-extension/dist`
4. Open a new tab

## Development

```bash
pnpm --filter @cuewise/browser-extension dev    # dev server with HMR, localhost:5173
pnpm --filter @cuewise/browser-extension test   # tests
pnpm lint                                       # Biome check (lint:fix to autofix)
pnpm type-check                                 # types across all packages
pnpm build                                      # build everything
```

## Repo layout

```
cuewise/
├── apps/
│   ├── browser-extension/   # Chrome/Edge extension (Manifest V3)
│   ├── macos/               # Native macOS app (Tauri + Swift posture sidecar)
│   ├── api/                 # Cloud-sync server (Cloudflare Worker + D1)
│   └── website/             # cuewise.app (Astro)
└── packages/
    ├── app/                 # Shared React app — components, stores, hooks
    ├── shared/              # Platform-agnostic types, utils, constants, ports
    ├── storage/             # Storage adapters and typed helpers
    ├── sync-engine/         # Sync cycle orchestration
    ├── sync-client/         # Typed cloud-sync API client
    ├── crypto/              # End-to-end encryption primitives
    ├── ui/                  # Shared UI primitives
    └── test-utils/          # Factories, mocks, fixtures
```

Platform differences are handled through ports and adapters, so the same React app runs in the extension and in the macOS shell. See [ARCHITECTURE.md](./ARCHITECTURE.md) for workspace responsibilities and how the clients run sync.

**Tech:** React 18, TypeScript, Vite, Tailwind CSS 4, Zustand, Vitest, Biome, Turbo, pnpm workspaces.

## Contributing

Contributions welcome. Please write tests for new behaviour, keep TypeScript strict (no `any`), and run `pnpm lint:fix` before opening a PR. See [CLAUDE.md](./CLAUDE.md) for conventions and code style.

## Licence

MIT — see [LICENSE](./LICENSE).

**Exception:** the cloud-sync server (`apps/api/`) is AGPL-3.0-only, see [`apps/api/LICENSE`](./apps/api/LICENSE). The extension and apps only talk to it over HTTP, so this changes nothing for them — it means anyone running a modified copy of the sync server as a service must publish their source.
