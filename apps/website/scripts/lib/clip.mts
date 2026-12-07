import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Page } from '@playwright/test';
import sharp from 'sharp';

/** The homepage crop of a 1440×810 @2x frame, matching the homepage stills. */
export const HOME_CROP = { width: 1980, height: 1300 };

export interface Point {
  x: number;
  y: number;
}

/** Frames of one page, with a drawn pointer: headless screenshots have none. */
export async function startClip(page: Page, from: Point) {
  await page.evaluate(({ x, y }) => {
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '26');
    svg.setAttribute('height', '26');
    svg.setAttribute('viewBox', '0 0 24 24');
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    arrow.setAttribute('d', 'M4 2l16 9.5-7 1.6-3.6 6.9z');
    arrow.setAttribute('fill', '#fff');
    arrow.setAttribute('stroke', '#111');
    arrow.setAttribute('stroke-width', '1.4');
    arrow.setAttribute('stroke-linejoin', 'round');
    svg.append(arrow);
    cursor.append(svg);
    Object.assign(cursor.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      zIndex: '2147483647',
      pointerEvents: 'none',
      transform: `translate(${x}px, ${y}px)`,
    });
    document.body.append(cursor);
  }, from);
  let at = from;
  const frames: Buffer[] = [];
  const place = async (point: Point) => {
    await page.mouse.move(point.x, point.y);
    await page.evaluate(({ x, y }) => {
      const cursor = document.getElementById('demo-cursor');
      if (cursor !== null) {
        cursor.style.transform = `translate(${x - 4}px, ${y - 2}px)`;
      }
    }, point);
  };
  const grab = async (count: number) => {
    for (let i = 0; i < count; i++) {
      frames.push(await page.screenshot({ type: 'png' }));
    }
  };
  return {
    frames,
    grab,
    /** Eases the pointer to `to` over `count` frames. */
    async move(to: Point, count = 20) {
      const start = at;
      for (let i = 1; i <= count; i++) {
        const ease = 1 - (1 - i / count) ** 3;
        await place({ x: start.x + (to.x - start.x) * ease, y: start.y + (to.y - start.y) * ease });
        frames.push(await page.screenshot({ type: 'png' }));
      }
      at = to;
    },
  };
}

/** Encodes frames at 15 fps, once per `[ffmpeg filter, file]` output. */
export function encodeClip(frames: Buffer[], outputs: [filter: string, file: string][]): void {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-clip-'));
  try {
    for (const [i, png] of frames.entries()) {
      writeFileSync(path.join(dir, `f${String(i).padStart(3, '0')}.png`), png);
    }
    for (const [filter, file] of outputs) {
      mkdirSync(path.dirname(file), { recursive: true });
      execFileSync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        '15',
        '-i',
        path.join(dir, 'f%03d.png'),
        '-vf',
        filter,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '24',
        '-movflags',
        '+faststart',
        '-an',
        file,
      ]);
      console.log(`${path.basename(file)} ${readdirSync(dir).length} frames`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The clip's last frame, cropped like its homepage clip, as the still shown before it plays. */
export async function writeHomePoster(
  frames: Buffer[],
  { left, top = 0 }: { left: number; top?: number },
  file: string
): Promise<void> {
  const last = frames.at(-1);
  if (last === undefined) {
    throw new Error('No frames to make a poster from');
  }
  const webp = await sharp(last)
    .extract({ left, top, ...HOME_CROP })
    .webp({ quality: 82 })
    .toBuffer();
  writeFileSync(file, webp);
  console.log(`${path.basename(file)} ${(webp.length / 1024).toFixed(0)} KB`);
}

/** The ffmpeg filter for a homepage clip whose crop starts at `left`, `top` (device pixels). */
export function homeCrop(left: number, top = 0): string {
  return `crop=${HOME_CROP.width}:${HOME_CROP.height}:${left}:${top},scale=1320:-2`;
}
