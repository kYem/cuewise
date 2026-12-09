import { assertPersisted, notifyDeleted, type Quote } from '@cuewise/shared';
import { updateQuotes } from '@cuewise/storage';
import { syncsLocalEdits } from './helpers';

export interface QuoteDeleteResult {
  /** Includes seed quotes, which are deleted but never sent as sync tombstones. */
  matched: number;
  remaining: Quote[];
}

export async function deleteQuotes(ids: readonly string[]): Promise<QuoteDeleteResult> {
  const idSet = new Set(ids);
  // Collected from the locked read: a pull may have removed some of these, and a tombstone for
  // one this write never deleted is authorship we do not have.
  const deletedCustomIds: string[] = [];
  let matched = 0;

  const { result, quotes: remaining } = await updateQuotes((current) => {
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
  return { matched, remaining };
}
