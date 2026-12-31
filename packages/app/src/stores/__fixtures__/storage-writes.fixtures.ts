import { vi } from 'vitest';

export function onSavesOf(key: string, answer: (save: () => Promise<void>) => Promise<void>): void {
  const set = vi.mocked(chrome.storage.local.set);
  const save = set.getMockImplementation() as (items: object) => Promise<void>;
  set.mockImplementation((items) => (key in items ? answer(() => save(items)) : save(items)));
}
