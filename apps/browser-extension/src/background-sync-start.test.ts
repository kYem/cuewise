// @vitest-environment jsdom
import { configurePlatform, type KeyValueStore } from '@cuewise/shared';
import { afterAll, describe, expect, it, vi } from 'vitest';

const { startMock } = vi.hoisted(() => ({ startMock: vi.fn(() => Promise.resolve()) }));

vi.mock('@cuewise/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cuewise/storage')>()),
  getReminders: vi.fn(() => Promise.resolve([])),
  setReminders: vi.fn(() => Promise.resolve({ success: true })),
  ensureSettingsMigrated: vi.fn(() => Promise.reject(new Error('storage unavailable'))),
}));

vi.mock('@cuewise/sync-engine', () => ({
  createSyncEngine: vi.fn(() => ({ start: startMock, handlePullWake: vi.fn() })),
}));

const chromeMock = {
  alarms: {
    create: vi.fn(() => Promise.resolve()),
    clear: vi.fn(() => Promise.resolve(true)),
    get: vi.fn(() => Promise.resolve(undefined)),
    onAlarm: { addListener: vi.fn(), removeListener: vi.fn() },
  },
  idle: {
    queryState: vi.fn(() => Promise.resolve('active')),
    onStateChanged: { addListener: vi.fn() },
  },
  notifications: {
    create: vi.fn(() => Promise.resolve('id')),
    clear: vi.fn(() => Promise.resolve(true)),
    onClicked: { addListener: vi.fn(), removeListener: vi.fn() },
    onButtonClicked: { addListener: vi.fn(), removeListener: vi.fn() },
  },
  storage: {
    local: {
      get: vi.fn(() => Promise.resolve({})),
      set: vi.fn(() => Promise.resolve()),
      remove: vi.fn(() => Promise.resolve()),
    },
    onChanged: { addListener: vi.fn() },
  },
  action: {
    setBadgeText: vi.fn(() => Promise.resolve()),
    setBadgeBackgroundColor: vi.fn(() => Promise.resolve()),
  },
  runtime: {
    getURL: (path: string) => path,
    getManifest: vi.fn().mockReturnValue({ version: '9.9.9' }),
    setUninstallURL: vi.fn().mockResolvedValue(undefined),
    onMessage: { addListener: vi.fn() },
    onInstalled: { addListener: vi.fn() },
    onStartup: { addListener: vi.fn() },
  },
  contextMenus: { onClicked: { addListener: vi.fn() } },
};

// Typed, not cast through unknown: a cast hides a missing method from tsc, and any caller that
// reached it would get a TypeError where the port contracts a value.
const noopStore: KeyValueStore = {
  supportsSync: true,
  get: async () => null,
  set: async () => ({ success: true }),
  remove: async () => true,
  getMany: async () => ({}),
  keys: async () => [],
  setMany: async () => ({ success: true }),
  removeMany: async () => true,
  getUsage: async () => ({ bytesInUse: 0, quota: 0 }),
};

afterAll(() => {
  vi.unstubAllEnvs();
});

// A settled migration delays the first storage touch; a rejected one would cancel it for the
// worker's whole lifetime, leaving the device silently unsynced until the next cold start.
describe('background: a settings migration that fails', () => {
  // Imported inside the test: vitest 5 clears mock calls before each test, and the setup file's
  // beforeEach replaces global.chrome.
  it('still starts the sync engine', async () => {
    global.chrome = chromeMock as unknown as typeof chrome;
    configurePlatform({ storage: noopStore });
    vi.stubEnv('VITE_SYNC_API_BASE_URL', 'https://sync.example.test');
    await import('./background');

    await vi.waitFor(() => expect(startMock).toHaveBeenCalled());
  }, 30_000);
});
