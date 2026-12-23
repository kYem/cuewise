import react from '@vitejs/plugin-react';
import { defineConfig, mergeConfig } from 'vitest/config';
import { sharedConfig } from '../../vitest.shared';
import pkg from './package.json';

export default mergeConfig(
  sharedConfig,
  defineConfig({
    plugins: [react()],
    // Mirrors the host apps' vite.config.ts define — SettingsModal reads these directly.
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __APP_NAME__: JSON.stringify('Cuewise'),
    },
    test: {
      // A spy restored after its assertions is skipped when one fails, and the next test in the
      // file then fails for a reason that is not its own.
      restoreMocks: true,
      projects: [
        {
          extends: true,
          test: {
            name: 'node',
            include: ['src/**/*.test.ts'],
            setupFiles: ['./vitest.setup.ts'],
          },
        },
        {
          extends: true,
          test: {
            name: 'dom',
            environment: 'jsdom',
            include: ['src/**/*.test.tsx'],
            setupFiles: ['./vitest.setup.ts', './vitest.setup.dom.ts'],
          },
        },
      ],
    },
  })
);
