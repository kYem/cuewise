import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import sharp from 'sharp';
import clips from '../../src/lib/clips.json' with { type: 'json' };

/** The homepage crop of a 1440×810 @2x frame, matching the homepage stills. */
export const HOME_CROP = { width: 1980, height: 1300 };

export const FPS = 30;

export interface Point {
  x: number;
  y: number;
}

/** The part of the viewport a clip shows, in CSS pixels. */
export interface Frame extends Point {
  width: number;
  height: number;
}

interface Camera {
  zoom: number;
  focus: Point;
}

const lerp = (a: number, b: number, x: number) => a + (b - a) * x;
const inOutCubic = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const bump = (p: number) => (p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p));

const PRESS = 0.18;
const RIPPLE = 0.5;

/**
 * Records a page frame by frame on one timeline: the page's clock and its CSS animations advance
 * exactly one frame per screenshot, under a drawn pointer and a camera that zooms on the page.
 */
export async function startClip(page: Page, { from, frame }: { from: Point; frame: Frame }) {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-clip-'));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  // Frozen from birth, so an animation a click starts can't run ahead while a screenshot is taken.
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  const pageNow = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(pageNow + 1);
  await page.evaluate(() => {
    const layer = document.createElement('div');
    layer.id = 'demo-pointer';
    layer.innerHTML = `
      <div data-ripple style="position:absolute;left:0;top:0;border-radius:50%;border:2px solid rgba(255,255,255,.9);box-shadow:0 0 12px rgba(196,181,253,.8);opacity:0"></div>
      <svg data-cursor viewBox="0 0 34 34" width="24" height="24" style="position:absolute;left:0;top:0;transform-origin:0 0;filter:drop-shadow(0 3px 6px rgba(0,0,0,.45))">
        <path d="M5 3 L5 27 L11.5 21 L15.8 30.5 L20 28.6 L15.8 19.4 L24.5 19.2 Z" fill="#fff" stroke="#15102a" stroke-width="2" stroke-linejoin="round"/>
      </svg>`;
    Object.assign(layer.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      pointerEvents: 'none',
    });
    document.documentElement.append(layer);
    document.body.style.transformOrigin = '0 0';
  });

  const viewport = page.viewportSize();
  if (viewport === null) {
    throw new Error('The clip needs a fixed viewport');
  }
  const frameCenter = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
  const dt = 1000 / FPS;
  const files: string[] = [];
  const clicks: number[] = [];
  let time = 0;
  let pointer = from;
  let camera: Camera = { zoom: 1, focus: frameCenter };

  // Centres the focus in the clip's frame, but never pulls the page's edge into the viewport.
  const offset = ({ zoom, focus }: Camera) => {
    const clampTo = (value: number, full: number) =>
      Math.min(0, Math.max(full - full * zoom, value));
    return {
      x: clampTo(frameCenter.x - zoom * focus.x, viewport.width),
      y: clampTo(frameCenter.y - zoom * focus.y, viewport.height),
    };
  };
  const toScreen = (point: Point, view = camera) => {
    const shift = offset(view);
    return { x: point.x * view.zoom + shift.x, y: point.y * view.zoom + shift.y };
  };

  const shoot = async () => {
    const shift = offset(camera);
    const screen = toScreen(pointer);
    let press = 0;
    let ripple: number | null = null;
    for (const at of clicks) {
      press = Math.max(press, bump((time - at + PRESS / 2) / PRESS));
      if (time >= at && time < at + RIPPLE) {
        ripple = (time - at) / RIPPLE;
      }
    }
    await page.mouse.move(screen.x, screen.y);
    await page.evaluate(
      ({ zoom, shift, screen, press, ripple, dt }) => {
        document.body.style.transform =
          zoom === 1 ? '' : `translate(${shift.x}px, ${shift.y}px) scale(${zoom})`;
        const layer = document.getElementById('demo-pointer');
        const cursor = layer?.querySelector<SVGElement>('[data-cursor]');
        const ring = layer?.querySelector<HTMLElement>('[data-ripple]');
        if (cursor) {
          cursor.style.transform = `translate(${screen.x - 3.5}px, ${screen.y - 2}px) scale(${1 - press * 0.16})`;
        }
        if (ring) {
          if (ripple === null) {
            ring.style.opacity = '0';
          } else {
            const r = 4 + 20 * (1 - (1 - ripple) ** 3);
            ring.style.opacity = String((1 - ripple) * 0.9);
            ring.style.width = `${r * 2}px`;
            ring.style.height = `${r * 2}px`;
            ring.style.transform = `translate(${screen.x - r}px, ${screen.y - r}px)`;
          }
        }
        for (const animation of document.getAnimations()) {
          if (animation.playState !== 'finished') {
            animation.currentTime = Number(animation.currentTime ?? 0) + dt;
          }
        }
      },
      { zoom: camera.zoom, shift, screen, press, ripple, dt }
    );
    const file = path.join(dir, `f${String(files.length).padStart(4, '0')}.png`);
    writeFileSync(file, await page.screenshot({ type: 'png' }));
    files.push(file);
    await page.clock.runFor(dt);
    time += dt / 1000;
  };

  /** Where a locator's centre sits on the unzoomed page. */
  const centerOf = async (target: Locator): Promise<Point> => {
    const box = await target.boundingBox();
    if (box === null) {
      throw new Error('Nothing to point at');
    }
    const shift = offset(camera);
    return {
      x: (box.x + box.width / 2 - shift.x) / camera.zoom,
      y: (box.y + box.height / 2 - shift.y) / camera.zoom,
    };
  };

  return {
    files,
    home: frameCenter,
    centerOf,
    async hold(seconds: number) {
      for (let i = 0; i < Math.round(seconds * FPS); i++) {
        await shoot();
      }
    },
    /** Eases the pointer and the camera together, the pointer on a slight arc as a hand moves. */
    async to({
      point,
      zoom,
      focus,
      seconds,
    }: {
      point?: Point;
      zoom?: number;
      focus?: Point;
      seconds: number;
    }) {
      const startPointer = pointer;
      const endPointer = point ?? pointer;
      const startCamera = camera;
      const endCamera = { zoom: zoom ?? camera.zoom, focus: focus ?? camera.focus };
      const count = Math.round(seconds * FPS);
      for (let i = 1; i <= count; i++) {
        const p = inOutCubic(i / count);
        const dx = endPointer.x - startPointer.x;
        const dy = endPointer.y - startPointer.y;
        const arc = Math.sin(Math.PI * p) * 0.12;
        pointer = {
          x: startPointer.x + dx * p - dy * arc,
          y: startPointer.y + dy * p + dx * arc,
        };
        camera = {
          zoom: lerp(startCamera.zoom, endCamera.zoom, p),
          focus: {
            x: lerp(startCamera.focus.x, endCamera.focus.x, p),
            y: lerp(startCamera.focus.y, endCamera.focus.y, p),
          },
        };
        await shoot();
      }
    },
    /** Presses the pointer and clicks the page under it at the bottom of the press. */
    async click() {
      clicks.push(time + PRESS / 2);
      await this.hold(PRESS / 2);
      const screen = toScreen(pointer);
      await page.mouse.click(screen.x, screen.y);
    },
    cleanup() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const BUCKET = 'cuewise-assets';
const ASSETS_ORIGIN = 'https://assets.cuewise.app';
const ACCOUNT_ID = '7bac9e203d10c5fa35794eb8d583609d';
const MANIFEST = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../src/lib/clips.json'
);

export type ClipName = keyof typeof clips;

/** Uploads a clip to the assets bucket under a content-hashed name, returning its URL. */
export function uploadClip(name: ClipName, file: string): string {
  const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
  const key = `website/clips/${name}-${hash}.mp4`;
  execFileSync(
    'wrangler',
    [
      'r2',
      'object',
      'put',
      `${BUCKET}/${key}`,
      '--file',
      file,
      '--content-type',
      'video/mp4',
      '--cache-control',
      'public, max-age=31536000, immutable',
      '--remote',
    ],
    { stdio: 'inherit', env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID } }
  );
  return `${ASSETS_ORIGIN}/${key}`;
}

/** Encodes a clip's frames through an ffmpeg filter into an MP4 at `file`. */
export function encodeClip(files: string[], filter: string, file: string): void {
  const dir = path.dirname(files[0] ?? '');
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(FPS),
    '-i',
    path.join(dir, 'f%04d.png'),
    '-vf',
    filter,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-tune',
    'animation',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '20',
    '-movflags',
    '+faststart',
    '-an',
    file,
  ]);
}

/**
 * Encodes frames once per `[ffmpeg filter, clip]` output, uploads each video to the assets
 * bucket under a content-hashed name, and points the site's clip manifest at it.
 */
export function publishClip(files: string[], outputs: [filter: string, name: ClipName][]): void {
  const dir = path.dirname(files[0] ?? '');
  const manifest: Record<string, string> = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  for (const [filter, name] of outputs) {
    const file = path.join(dir, `${name}.mp4`);
    encodeClip(files, filter, file);
    manifest[name] = uploadClip(name, file);
    console.log(`${name} ${files.length} frames -> ${manifest[name]}`);
  }
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}

/** The clip's last frame, cropped like its homepage clip, as the still shown before it plays. */
export async function writeHomePoster(
  files: string[],
  { left, top = 0 }: { left: number; top?: number },
  file: string
): Promise<void> {
  const last = files.at(-1);
  if (last === undefined) {
    throw new Error('No frames to make a poster from');
  }
  const webp = await sharp(readFileSync(last))
    .extract({ left, top, ...HOME_CROP })
    .webp({ quality: 82 })
    .toBuffer();
  writeFileSync(file, webp);
  console.log(`${path.basename(file)} ${(webp.length / 1024).toFixed(0)} KB`);
}

/** The ffmpeg filter for a homepage clip whose crop starts at `left`, `top` (device pixels). */
export function homeCrop(left: number, top = 0): string {
  return `crop=${HOME_CROP.width}:${HOME_CROP.height}:${left}:${top},scale=1320:-2:flags=lanczos`;
}

/** The homepage crop starting at `left`, `top` (device pixels), in CSS pixels of a @2x page. */
export function homeFrame(left: number, top = 0): Frame {
  return { x: left / 2, y: top / 2, width: HOME_CROP.width / 2, height: HOME_CROP.height / 2 };
}
