import { assertPersisted, notifyDeleted, type Quote } from '@cuewise/shared';
import { updateQuotes } from '@cuewise/storage';

/**
 * Seed quotes do reach the account — the enroll backfill claims every stored id — but only a
 * custom quote's edit is announced from here, so a seed edit stays on this device.
 */
export function syncsLocalEdits(quote: Quote | null): boolean {
  return quote?.isCustom === true;
}

export interface DeletedQuotes {
  /** Seed quotes count too: they are deletable, just not announced. */
  matched: number;
  quotes: Quote[];
}

/** Store-free, so the service worker can finish a delete whose page has closed. */
export async function deleteQuotes(ids: string[]): Promise<DeletedQuotes> {
  const idSet = new Set(ids);
  // Collected from the locked read: a pull may have removed some of these, and a tombstone for
  // one this write never deleted is authorship we do not have.
  const deletedCustomIds: string[] = [];
  let matched = 0;

  const { result, quotes } = await updateQuotes((current) => {
    for (const q of current) {
      if (!idSet.has(q.id)) {
        continue;
      }
      matched += 1;
      if (syncsLocalEdits(q)) {
        deletedCustomIds.push(q.id);
      }
    }
    return current.filter((q) => !idSet.has(q.id));
  });
  // Nothing matched, so a failed write would tell the user to free space for a delete that has
  // already happened.
  if (matched > 0) {
    assertPersisted(result);
  }
  for (const id of deletedCustomIds) {
    notifyDeleted('quotes', id);
  }
  return { matched, quotes };
}
