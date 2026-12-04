import { afterEach, describe, expect, it, vi } from 'vitest';
import { TARGETS, type TargetBrowser } from './target-browser';

async function loadViteConfig(browser: TargetBrowser) {
  vi.stubEnv('CUEWISE_BROWSER', browser);
  vi.resetModules();
  return (await import('../vite.config')).default;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the Vite config', () => {
  it('builds Chrome into dist and leaves the bundle env alone', async () => {
    const config = await loadViteConfig('chrome');

    expect(config.build?.outDir).toBe('dist');
    expect(Object.keys(config.define ?? {})).not.toContain(
      'import.meta.env.VITE_SYNC_API_BASE_URL'
    );
  });

  it('builds Firefox into its own directory with every blanked key defined empty', async () => {
    const config = await loadViteConfig('firefox');

    expect(config.build?.outDir).toBe('dist-firefox');
    for (const key of TARGETS.firefox.blankedEnv) {
      expect(config.define).toHaveProperty([`import.meta.env.${key}`], '""');
    }
  });
});
