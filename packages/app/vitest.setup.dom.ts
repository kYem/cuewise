import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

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

// Cleanup React Testing Library after each test
afterEach(() => {
  cleanup();
});
