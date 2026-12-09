import { execFileSync } from 'node:child_process';

function git(args: string[]): string | null {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

/** Which commit a local build came from and when it was built, e.g. `5233971* · 9 Dec 20:31`. */
export function buildLabel(now: Date = new Date()): string {
  const commit = git(['rev-parse', '--short=7', 'HEAD']) ?? 'no git';
  const dirty = git(['status', '--porcelain']) ? '*' : '';
  const built = now.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${commit}${dirty} · ${built.replace(',', '')}`;
}
