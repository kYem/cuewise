import type { ComparisonRow } from '../comparison';
import type { PromoChapterKey } from '../promo-chapters';

/** Who a part of the walkthrough favours. `free` is for what the competitor charges for. */
export type BeatSide = 'both' | 'us' | 'free' | 'only' | 'them';

export interface Beat {
  side: BeatSide;
  /** What the competitor does here. Left out when both do the same. */
  them?: string;
  us: string;
}

export interface Loss {
  name: string;
  text: string;
}

export interface VersusLink {
  href: string;
  label: string;
}

export interface Versus {
  slug: string;
  name: string;
  title: string;
  description: string;
  checked: string;
  /** One line per part of the walkthrough film, shown while that part plays. */
  beats: Record<PromoChapterKey, Beat>;
  losses: Loss[];
  stay: { lead: string; text: string; links: VersusLink[] };
  /** The competitor's paid tier, when it has one. */
  paidLabel?: string;
  rows: ComparisonRow[];
  faqs: { q: string; a: string }[];
}
