import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildExtension, setE2eBuildDir } from './extension-harness';

export default function globalSetup(): () => void {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-ext-e2e-'));
  buildExtension({}, { outDir: dir });
  setE2eBuildDir(dir);
  return () => rmSync(dir, { recursive: true, force: true });
}
