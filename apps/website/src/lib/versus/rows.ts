import type { ComparisonRow } from '../comparison';

export function strongerSide(row: ComparisonRow): 'them' | 'us' | undefined {
  if (row.winner) {
    return row.winner;
  }
  const themFull = row.themHas === 'included';
  const usFull = row.usHas === 'included';
  if (themFull === usFull) {
    return undefined;
  }
  return usFull ? 'us' : 'them';
}
