# Cuewise hero film

“Where was I?” follows one unfinished proposal from a crowded desktop to a completed focus session.
The homepage plays a silent 39-second loop. The MP4 has a synthesized stereo score and holds on
the end card instead of looping.

| Time | Scene |
|---|---|
| 0:00 | A crowded workday, then ⌘T |
| 0:03 | The Glass new tab over Paper Lantern Harbor |
| 0:05 | Move yesterday's proposal into Today's Focus |
| 0:09 | Refresh the quote, favorite it and keep it in view during focus mode |
| 0:16 | Start a 25-minute Pomodoro |
| 0:18 | Switch to the ocean at sunset, then the Swiss Alps |
| 0:21 | Time lapse, check off the proposal, see 3/3 |
| 0:27 | Reveal and grade a flashcard on a short break |
| 0:32 | Snooze the reminder to send the proposal for five minutes |
| 0:36 | Cuewise end card |

The opening quote is from the app's Inspiration collection and [Steve Jobs’s Stanford address](https://news.stanford.edu/stories/2005/06/youve-got-find-love-jobs-says).
The second is a custom quote from [Lao Tzu’s Tao Te Ching, chapter 64](https://terebess.hu/english/tao/rivenrock.html).

## Preview and render

From `apps/website`, with the workspace dependencies, Playwright Chromium and ffmpeg with libx264 installed:

```sh
pnpm dev                      # Open /#showcase or /promo/index.html?t=6.5
pnpm promo                    # Write promo/out/cuewise-promo.mp4
pnpm promo --still 19.2       # Write promo/out/still-19.2.png
pnpm promo --from 12 --to 20  # Render a slice
pnpm promo --fps 60
```

Set `CHROMIUM_PATH` or `FFMPEG` to use another executable. The renderer loads the wallpapers from assets.cuewise.app, so it needs a network connection.
Keep generated files in the ignored `promo/out/` folder.

## Editing

- `public/promo/index.html` and `promo.css` recreate the app in a 1440 × 810 stage. Fonts are local; the 1920px WebPs live in R2 under `website/promo/` with content-hashed names, so upload a changed image under a new hash. The opening and closing use Paper Lantern Harbor from Cuewise's Anime collection.
- The photos come from Cuewise's Unsplash catalog. [Ocean at sunset](https://images.unsplash.com/photo-1439405326854-014607f694d7) by [Joseph Barrientos](https://unsplash.com/@jbcreate_?utm_source=cuewise&utm_medium=referral) and [Weisshorn](https://images.unsplash.com/photo-1506905925346-21bda4d32df4) by [Sam Ferrara](https://unsplash.com/@samferrara?utm_source=cuewise&utm_medium=referral).
- `public/promo/promo.js` exposes `window.promo.seek(seconds)`. The click timeline drives the pointer
  and sound effects. Keep the HTML scene starts in sync for musical cues.
- `src/components/home/PromoStage.astro` defines the chapter buttons, captions and paused stills.
  `public/scripts/home-promo.js` synchronizes the controls and pauses playback offscreen.
- `src/assets/promo/` holds the stills the homepage shows while the film loads. After changing the opening or the 4-second frame,
  re-render them with `--still 0` (`opening.webp`) and `--still 4` (`reduced-motion.webp`).
- `promo/render.mts` steps through the film at 1920 × 1080 with Playwright and encodes it with ffmpeg.
  `promo/music.mts` generates the score and effects.
- Run `pnpm e2e home-promo.spec.ts` to check playback and reduced motion against the production build.
