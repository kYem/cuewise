import { type ConceptCard, conceptCardSchema, STORAGE_KEYS } from '@cuewise/shared';
import {
  keepValidListItems,
  type StorageResult,
  setInStorage,
  setValidatedListInStorage,
} from './chrome-storage';
import { withCollectionLock } from './collection-lock';
import { getListRaw } from './raw-list';
import { getStorageArea } from './settings';

// Concept Cards (spaced-repetition learning cards)
/** Raw-then-validate for the same reason as getGoals. */
export async function getConceptCards(): Promise<ConceptCard[]> {
  const area = await getStorageArea();
  const raw = await getListRaw<unknown>(STORAGE_KEYS.CONCEPT_CARDS, area);
  return keepValidListItems<ConceptCard>(raw, conceptCardSchema, STORAGE_KEYS.CONCEPT_CARDS, area);
}

export async function setConceptCards(cards: ConceptCard[]): Promise<StorageResult> {
  const area = await getStorageArea();
  return setValidatedListInStorage(STORAGE_KEYS.CONCEPT_CARDS, cards, conceptCardSchema, area);
}

export async function getConceptCardsRaw(): Promise<ConceptCard[]> {
  return getListRaw<ConceptCard>(STORAGE_KEYS.CONCEPT_CARDS, await getStorageArea());
}

export async function setConceptCardsRaw(cards: ConceptCard[]): Promise<StorageResult> {
  return setInStorage(STORAGE_KEYS.CONCEPT_CARDS, cards, await getStorageArea());
}

/** Changes the concept deck, reading inside the lock. See `updateGoals` for why. */
export async function updateConceptCards(
  mutate: (cards: ConceptCard[]) => ConceptCard[]
): Promise<{ result: StorageResult; cards: ConceptCard[] }> {
  return withCollectionLock('conceptCards', async () => {
    const cards = mutate(await getConceptCards());
    return { result: await setConceptCards(cards), cards };
  });
}
