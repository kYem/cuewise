import { vi } from 'vitest';

export type QuickLinksTab = typeof import('../quick-links-store').useQuickLinksStore;

/** A separate copy of the store, as another open tab has. */
export async function openQuickLinksTab(): Promise<QuickLinksTab> {
  vi.resetModules();
  const { useQuickLinksStore } = await import('../quick-links-store');
  await useQuickLinksStore.getState().initialize();
  return useQuickLinksStore;
}
