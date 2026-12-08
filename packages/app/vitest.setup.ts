import { configureLogger, configurePlatform } from '@cuewise/shared';
import { fakeNotifier, installChromeStorageMock } from '@cuewise/test-utils/mocks';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Expected-error paths log through the shared logger; silence it so failures
// stand out. Suites that assert on logging vi.mock @cuewise/shared instead.
configureLogger({ enabled: false });

// Incidental consumers (page components embedding EmptyState/celebration) must not
// run the real lottie SVG renderer in jsdom. Dedicated lottie tests override this
// with their own per-file vi.mock.
vi.mock('lottie-web/build/player/lottie_light', () => ({
  default: {
    loadAnimation: vi.fn(() => ({
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      destroy: vi.fn(),
      goToAndStop: vi.fn(),
      play: vi.fn(),
    })),
  },
}));

// Mock scrollIntoView and ResizeObserver, which JSDOM doesn't implement
Element.prototype.scrollIntoView = () => {};
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// chrome must exist at import time too, so @cuewise/storage self-registers the
// ChromeKeyValueStore backend (mirroring the real extension) rather than the
// localStorage dev fallback.
installChromeStorageMock();

beforeEach(() => {
  installChromeStorageMock();

  // Default no-op platform so stores never throw on getScheduler()/getNotifier();
  // individual store tests override with spies via configurePlatform().
  configurePlatform({
    scheduler: {
      deliversInBackground: false,
      persistsAcrossRestarts: false,
      scheduleAt: async () => {},
      cancel: async () => {},
    },
    notifier: fakeNotifier(),
  });
});

// Cleanup React Testing Library after each test
afterEach(() => {
  cleanup();
});
