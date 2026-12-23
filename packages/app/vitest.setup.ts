import { configureLogger, configurePlatform } from '@cuewise/shared';
import { fakeNotifier, installChromeStorageMock } from '@cuewise/test-utils/mocks';
import { beforeEach } from 'vitest';

// Expected-error paths log through the shared logger; silence it so failures
// stand out. Suites that assert on logging vi.mock @cuewise/shared instead.
configureLogger({ enabled: false });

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
