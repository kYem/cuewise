/** The release the new tab announces. Bump `id` (yyyy-MM-dd) with a new headline for each notable release. */
export const WHATS_NEW = {
  id: '2026-12-13',
  headline: 'Drawn backgrounds and a calmer Insights page',
} as const;

export type WhatsNewAction = 'show' | 'record' | 'none';

/**
 * `record` marks a fresh install as up to date without announcing anything.
 * Ids compare as day strings, so a newer id synced from another device never re-shows an older notice.
 */
export function whatsNewAction(params: {
  seenId: string | null;
  hasSeenOnboarding: boolean;
  latestId: string;
}): WhatsNewAction {
  const { seenId, hasSeenOnboarding, latestId } = params;
  if (seenId !== null && seenId >= latestId) {
    return 'none';
  }
  return hasSeenOnboarding ? 'show' : 'record';
}
