import type { QuoteCollection } from '@cuewise/shared';
import { createSelectorMock } from '@cuewise/test-utils';
import { quoteFactory } from '@cuewise/test-utils/factories';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useQuoteStore } from '../stores/quote-store';
import { CollectionList } from './CollectionList';

vi.mock('../stores/quote-store', () => ({
  useQuoteStore: vi.fn(),
}));

const mine: QuoteCollection = {
  id: 'c1',
  name: 'Morning Motivation',
  createdAt: new Date().toISOString(),
};

type QuoteStore = ReturnType<typeof useQuoteStore.getState>;

function renderList(deleted: boolean) {
  const deleteCollection = vi.fn<QuoteStore['deleteCollection']>().mockResolvedValue(deleted);
  vi.mocked(useQuoteStore).mockImplementation(
    createSelectorMock({
      collections: [mine],
      quotes: [],
      deleteCollection,
      toggleFavorite: vi.fn(),
      hideQuote: vi.fn(),
      unhideQuote: vi.fn(),
      bulkDelete: vi.fn(),
      editQuote: vi.fn(),
    })
  );
  render(<CollectionList />);
  return { deleteCollection };
}

async function openDeleteConfirm(): Promise<void> {
  fireEvent.click(screen.getByTitle('Delete collection'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument());
}

describe('CollectionList deleting a collection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // The dialog relabels to "Processing..." while the write is in flight, so a plain
  // queryByRole('Delete') is already null before the outcome is known.
  it('closes the confirmation once the delete lands', async () => {
    renderList(true);

    await openDeleteConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Processing...' })).not.toBeInTheDocument()
    );
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('keeps the confirmation open when the delete did not land', async () => {
    renderList(false);

    await openDeleteConfirm();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled());
  });
});

describe('CollectionList editing a quote inside a collection', () => {
  it('opens the edit dialog for a quote of your own', async () => {
    const own = quoteFactory.build({ id: 'own', isCustom: true, collectionIds: [mine.id] });
    vi.mocked(useQuoteStore).mockImplementation(
      createSelectorMock({
        collections: [mine],
        quotes: [own],
        deleteCollection: vi.fn(),
        toggleFavorite: vi.fn(),
        hideQuote: vi.fn(),
        unhideQuote: vi.fn(),
        bulkDelete: vi.fn(),
        editQuote: vi.fn(),
      })
    );
    render(<CollectionList />);

    fireEvent.click(screen.getByText(mine.name));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit quote' }));

    expect(await screen.findByRole('heading', { name: 'Edit Quote' })).toBeInTheDocument();
  });
});

describe('CollectionList forms', () => {
  it('drops the create form when a collection is edited instead', async () => {
    renderList(true);
    fireEvent.click(screen.getByRole('button', { name: 'New Collection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit collection' }));

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByText('Edit Collection')).not.toBeInTheDocument());
    expect(screen.queryByText('Create Collection')).not.toBeInTheDocument();
  });
});

describe('CollectionList switching from create to edit', () => {
  it('fills the edit form with the collection, not the create form state', () => {
    renderList(true);
    fireEvent.click(screen.getByRole('button', { name: 'New Collection' }));

    fireEvent.click(screen.getByRole('button', { name: 'Edit collection' }));

    expect(screen.getByDisplayValue(mine.name)).toBeInTheDocument();
  });
});

describe('CollectionList with no collections', () => {
  it('shows the empty state inside the collections panel', () => {
    vi.mocked(useQuoteStore).mockImplementation(
      createSelectorMock({ collections: [], quotes: [], bulkDelete: vi.fn() })
    );
    render(<CollectionList />);

    expect(
      within(screen.getByRole('region', { name: 'Collections' })).getByText('No collections yet')
    ).toBeInTheDocument();
  });
});
