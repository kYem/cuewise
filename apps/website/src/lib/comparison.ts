export type Availability = 'included' | 'limited' | 'paid' | 'none';

export function statusLabel(status: Availability, paidLabel: string): string {
  const labels: Record<Availability, string> = {
    included: 'Free',
    limited: 'Limited free',
    paid: `${paidLabel} only`,
    none: 'Not offered',
  };
  return labels[status];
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
  themHas?: Availability;
  usHas?: Availability;
}
