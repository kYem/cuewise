import path from 'node:path';
import { crx } from '@crxjs/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { buildLabel } from './manifest/build-label';
import { envDefines, TARGETS, targetBrowser } from './manifest/target-browser';
import manifest from './manifest.config';
import pkg from './package.json';

const browser = targetBrowser();

export default defineConfig({
  plugins: [react(), crx({ manifest, browser })],
  resolve: {
    alias: {
      // Ensure single React instance for libraries that bundle their own React
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_NAME__: JSON.stringify('Cuewise'),
    __BUILD_LABEL__: JSON.stringify(buildLabel()),
    ...envDefines(browser),
  },
  server: {
    hmr: {
      host: 'localhost',
      port: 5173,
    },
    strictPort: true,
    port: 5173,
  },
  legacy: {
    // Skip WebSocket token check for chrome extension dev mode
    // Required for Vite 6.0.9+ CORS policy with @crxjs
    skipWebSocketTokenCheck: true,
  },
  build: {
    outDir: TARGETS[browser].outDir,
    rollupOptions: {
      input: {
        newtab: 'index.html',
        popup: 'popup.html',
        offscreen: 'offscreen.html',
      },
    },
    // Use esbuild for fast minification (default, ~100x faster than terser)
    // Our logger abstraction handles console filtering via configuration
    minify: 'esbuild',
  },
});
