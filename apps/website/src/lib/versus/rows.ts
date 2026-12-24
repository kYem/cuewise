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

/** How many of the rows that track availability each side includes in full, free. */
export function freeScore(rows: ComparisonRow[]): { total: number; them: number; us: number } {
  const tracked = rows.filter((row) => row.themHas && row.usHas);
  return {
    total: tracked.length,
    them: tracked.filter((row) => row.themHas === 'included').length,
    us: tracked.filter((row) => row.usHas === 'included').length,
  };
}
