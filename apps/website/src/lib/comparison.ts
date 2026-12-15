import type { IconName } from './home-content';

export type Availability = 'included' | 'limited' | 'paid' | 'none';

export const STATUS_PATHS: Record<Availability, string> = {
  included: '<path d="M20 6 9 17l-5-5"/>',
  limited: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  paid: '<rect width="16" height="10" x="4" y="11" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  none: '<path d="M18 6 6 18M6 6l12 12"/>',
};

export function statusLabel(status: Availability, paidLabel: string): string {
  const labels: Record<Availability, string> = {
    included: 'Free',
    limited: 'Limited free',
    paid: `${paidLabel} only`,
    none: 'Not offered',
  };
  return labels[status];
}

export function statusPhrase(status: Availability, paidLabel: string): string {
  return status === 'paid'
    ? statusLabel(status, paidLabel)
    : statusLabel(status, paidLabel).toLowerCase();
}

export function ourStatusLabel(status: Availability): string {
  return status === 'limited' ? 'Partial' : statusLabel(status, 'Paid');
}

export interface ComparisonRow {
  aspect: string;
  // Trusted, authored HTML so a cell can carry entities and links.
  them: string;
  us: string;
  winner?: 'them' | 'us';
  group?: string;
  icon?: IconName;
  themHas?: Availability;
  usHas?: Availability;
  key?: boolean;
}

export interface ComparisonGroup {
  name?: string;
  rows: ComparisonRow[];
}

export function groupRows(rows: ComparisonRow[]): ComparisonGroup[] {
  const groups: ComparisonGroup[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && last.name === row.group) {
      last.rows.push(row);
    } else {
      groups.push({ name: row.group, rows: [row] });
    }
  }
  return groups;
}
