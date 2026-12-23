import { vi } from 'vitest';

export const invokeMock = vi.fn<(command: string) => Promise<unknown>>();
export const openMock = vi.fn<(url: string) => Promise<void>>();

/** Answers each loopback command; `wait` is what oauth_loopback_wait settles with. */
export function loopbackCommands(wait: () => Promise<unknown>, listen = async () => 52100) {
  invokeMock.mockImplementation(async (command) => {
    if (command === 'oauth_loopback_listen') {
      return listen();
    }
    if (command === 'oauth_loopback_wait') {
      return wait();
    }
    return undefined;
  });
}
