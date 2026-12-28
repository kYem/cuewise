// Runs one journey against two builds and joins the recordings side by side, labelled Before and After.
// Usage: node compare.mts <journey> <before-ext-dir> <after-ext-dir>   the journey must call ctx.record(page)
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FONT = '/System/Library/Fonts/Supplemental/Arial Bold.ttf';
const drive = path.join(path.dirname(fileURLToPath(import.meta.url)), 'drive.mts');
const [journey, beforeDir, afterDir] = process.argv.slice(2);
if (!journey || !beforeDir || !afterDir) {
  console.error('usage: node compare.mts <journey> <before-ext-dir> <after-ext-dir>');
  process.exit(2);
}

function recordIn(extensionDir: string): string {
  if (!existsSync(path.join(extensionDir, 'manifest.json'))) {
    throw new Error(`no build in ${extensionDir}; make one with build.sh <dir>`);
  }
  const { status, stdout } = spawnSync('node', [drive, journey, extensionDir], {
    encoding: 'utf8',
    env: { ...process.env, CUEWISE_SAME_PICKS: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (status !== 0) {
    throw new Error(`${journey} failed in ${extensionDir}: ${stdout}`);
  }
  const evidenceDir = stdout.match(/evidence: (.+)/)?.[1];
  const video = path.join(evidenceDir ?? '', 'video.webm');
  if (!existsSync(video)) {
    throw new Error(`${journey} recorded nothing; call ctx.record(page) in it`);
  }
  return video;
}

function panel(input: number, label: string): string {
  return `[${input}:v]scale=1000:-2,pad=iw+16:ih+56:8:48:color=0xe9e6e1,drawtext=fontfile='${FONT}':text='${label}':fontsize=26:x=12:y=12[${label}]`;
}

const before = recordIn(beforeDir);
const after = recordIn(afterDir);
const joined = path.join(path.dirname(after), 'before-after.mp4');
execFileSync(
  'ffmpeg',
  [
    ...['-loglevel', 'error', '-y', '-i', before, '-i', after],
    ...['-filter_complex', `${panel(0, 'Before')};${panel(1, 'After')};[Before][After]hstack`],
    ...['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', joined],
  ],
  { stdio: 'inherit' }
);
console.log(`before: ${path.dirname(before)}\nafter: ${path.dirname(after)}\nvideo: ${joined}`);
