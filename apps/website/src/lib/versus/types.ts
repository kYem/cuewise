import type { ComparisonRow } from '../comparison';
import type { ShotName } from '../shot-image';

export type TradeKind = 'keep' | 'gain' | 'lose';

export interface Crop {
  x: number;
  y: number;
  width: number;
}

export interface Gain {
  title: string;
  text: string;
  them: string;
  shot: ShotName;
  alt: string;
  crop: Crop;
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
  verdict: { them: string; us: string };
  sub: string;
  stage: { shot: ShotName; alt: string };
  trade: Record<TradeKind, { line: string; more: string }>;
  gains: Gain[];
  also: string;
  losses: Loss[];
  stay: { lead: string; text: string; links: VersusLink[] };
  /** The competitor's paid tier, when it has one. */
  paidLabel?: string;
  rows: ComparisonRow[];
  faqs: { q: string; a: string }[];
}
