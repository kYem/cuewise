import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildSite, setSiteBuildDir } from './site-build';

export default function globalSetup(): () => void {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-site-e2e-'));
  buildSite(dir);
  setSiteBuildDir(dir);
  return () => rmSync(dir, { recursive: true, force: true });
}
