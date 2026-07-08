# @cuewise/macos (future) — posture-tracking POC

> **Status: proof of concept, not the real app.** This folder is a placeholder
> for a future native macOS build of Cuewise. Right now it contains a single
> throwaway spike that answers one question: **can a laptop webcam produce a
> posture signal stable enough to build gentle nudges on?** Everything here is
> disposable — we'll do it properly once the signal is proven.

## Why this exists

The interesting feature idea is opt-in webcam **posture / screen-habit** nudges
(tech-neck, sitting too close, chronic head tilt, "you've been staring for 90
minutes"). The uncertain part isn't the camera or the ML — Apple's Vision
framework does on-device face analysis for free — it's whether the numbers are
**stable and meaningful enough** that nudges won't feel random. This spike is
the cheap kill-switch: watch the live readout for 20 minutes and decide.

### What a laptop webcam can and can't see

| Signal | Detectable? | Notes |
|--------|-------------|-------|
| Forward-head / "tech-neck" | ✅ | Leaning toward the screen — the #1 desk problem |
| Sitting too close | ✅ | Face bounding-box size |
| Chronic head tilt | ✅ | Roll angle |
| Presence / staring | ✅ | Enables 20-20-20 / long-session nudges |
| Actual spinal posture | ❌ | Camera can't see your back. We don't pretend to. |

The design bet: don't score *absolute* posture (fragile pseudo-science). Capture
a **baseline** ("sit how you'd like to sit") and report **deviation** from it.
The spike auto-captures a baseline after a few readings, or press `c` to reset.

## Run it

Requires macOS + Swift toolchain (Command Line Tools is enough). Build the
`.app` bundle and launch it — the bundle is what gives it a **menu-bar
indicator** (a bare `swift run` binary is not a bundled app, and macOS won't
grant a non-bundled process a status item):

```bash
cd posture-spike
./make-app.sh
open .build/PostureSpike.app
```

First launch triggers a camera-permission prompt for **Cuewise Posture Spike** —
grant it (or in System Settings → Privacy & Security → Camera). macOS shows its
OS-enforced green camera indicator the whole time.

A flat, solid-color shape appears in your menu bar (top-right), updated every ~2s:

```
● good      green    · near baseline
▲ ease up   orange   · leaning in a little   (↓ appended once sustained)
■ sit back  red      · leaning in / looking down a lot
◌ away      gray     · no face in frame
```

Distinct shape *and* solid color per state (not glossy emoji), so it stays
legible with color-vision deficiency and in grayscale.

Click the dot for live numbers, rolling summaries, and controls:

```
Now
  good   neckΔ -0.012   dist +0.31   tilt +1.2°
  leaning in: 0:18   · nudge at 0:30
Last 5 minutes
  ● 82%   ▲ 12%   ■ 4%   ○ 2%
  leaning in: 0:38   worst neckΔ +0.061   (142 samples)
This session
  ● 79%   ▲ 14%   ■ 5%   ○ 2%
  since 09:41:20
Recent
  09:58:14  ●  neckΔ -0.012
  09:58:12  ▲  neckΔ +0.044
  …
Pause monitoring ▸  (15 min / 1 hr / until I resume)
Recalibrate to current posture   ⌘C
Quit posture spike               ⌘Q
```

- `dist` — face height as a fraction of frame; larger = closer to screen
- `neckΔ` — signed deviation of the tech-neck metric from your baseline (this is
  the number the whole feature lives or dies on; positive = leaning in)
- `tilt` — head roll in degrees

Two design lessons from comparable apps are baked in:
the **slouch cue only fires after ~30s of *sustained* leaning-in** (never a
momentary lean), and there's a **Pause** escape hatch. Everything else — real
nudges, AirPods mode, settings — is intentionally left for "doing it properly".

Samples are also appended to
`~/Library/Application Support/CuewisePostureSpike/posture-samples.jsonl`
(see privacy note). Running `swift run PostureSpike` also works and prints the
same readout to the terminal, but without the menu-bar item.

## The go / no-go decision

Sit with it ~20 minutes and watch `neckΔ`:

- ✅ **Go** — steady when you hold still; moves sensibly when you lean in / look
  down / sit back; recovers when you leave and return; survives a lighting change.
- ❌ **No-go** — `neckΔ` jitters while you're motionless, or baseline drifts until
  it's meaningless. That means the raw signal is too noisy for gentle nudges, and
  no UX polish saves it. Better to learn that now.

The other known risk isn't technical — it's **nag fatigue**. That's a UX problem
for the real feature, out of scope for this signal probe.

## Privacy (the whole point)

- **On-device only.** Vision ships in macOS; nothing is uploaded, no network.
- **No image is ever stored.** Frames are analyzed in RAM and discarded each tick.
- `posture-samples.jsonl` contains **only derived numbers** (distance ratio,
  deviation, tilt, timestamps) — never pixels. It's gitignored anyway.
- The real feature would be **off by default, explicit opt-in**, with the OS
  green dot and an easy global pause.

## Structure

```
posture-spike/
  Info.plist         ← bundle metadata: LSUIElement (menu-bar only) + camera usage
  make-app.sh        ← builds + ad-hoc-signs the .app so the status item appears
  Sources/
    PostureKit/      ← the part worth keeping (reusable, no camera/UI deps)
      PostureSample  ← the derived reading — becomes a @cuewise/shared type later
      FaceMetrics    ← raw signals from one Vision observation
      Smoothing      ← EMA jitter control
      PostureAnalyzer← observations → smoothed, calibrated samples
    PostureSpike/    ← throwaway runner (camera wiring + menu-bar UI)
      CameraSession  ← AVFoundation capture + Vision, throttled
      StatusController← menu-bar status item (dot, slouch cue, dropdown)
      main.swift     ← permission, capture loop, JSONL, menu-bar app setup
```

## Doing it properly later

If the signal proves out, graduating this is mechanical, not a rewrite:

1. `PostureSample` / `PostureStatus` move into `packages/shared/src/types.ts`
   and a `POSTURE_SAMPLES` storage key is added.
2. `PostureKit` stays the analysis engine; the throwaway runner is replaced by
   the real app shell (native SwiftUI, or a Tauri sidecar reusing the extension's
   React UI — that stack choice is its own decision).
3. Samples are persisted to shared storage and surfaced on the **Insights** page
   alongside pomodoro/focus data, plus nudge UX (frequency, snooze, quiet hours).
4. This folder becomes the real `@cuewise/macos` workspace member.
