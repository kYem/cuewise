import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Mock scrollIntoView which is not implemented in JSDOM
Element.prototype.scrollIntoView = () => {};

// Cleanup React Testing Library after each test
afterEach(() => {
  cleanup();
});
