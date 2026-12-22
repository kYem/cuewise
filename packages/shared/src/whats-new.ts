export interface AnnouncedRelease {
  version: `${number}.${number}`;
  headline: string;
}

/** The release the menu points to, worded as on cuewise.app/whats-new; null announces nothing. */
export const ANNOUNCED_RELEASE: AnnouncedRelease | null = {
  version: '1.32',
  headline: 'Festive season backgrounds',
};

export const WHATS_NEW_SHOW_MS = 7 * 24 * 60 * 60 * 1000;

export type WhatsNewAction = 'show' | 'record' | 'none';

/** Numeric per part, so 1.10 sorts after 1.9. */
function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/** `record` marks the release seen without announcing it, for a new install. */
export function whatsNewAction(params: {
  seenVersion: string | null;
  hasSeenOnboarding: boolean;
  announcedVersion: string;
}): WhatsNewAction {
  const { seenVersion, hasSeenOnboarding, announcedVersion } = params;
  if (seenVersion !== null && compareVersions(seenVersion, announcedVersion) >= 0) {
    return 'none';
  }
  return hasSeenOnboarding ? 'show' : 'record';
}
