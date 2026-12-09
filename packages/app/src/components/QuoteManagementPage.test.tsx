import type { Quote, QuoteCollection } from '@cuewise/shared';
import { quoteFactory } from '@cuewise/test-utils/factories';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { usePendingDeletes } from '../hooks/useUndoableQuoteDelete';
import { useQuoteStore } from '../stores/quote-store';
import { useToastStore } from '../stores/toast-store';
import { QuoteManagementPage } from './QuoteManagementPage';

// A failed initialize leaves the quotes empty and isLoading false — the exact shape the effect
// used to gate on, so it re-fired on every store update: a storage read and an error toast each.
describe('QuoteManagementPage initialization', () => {
  it('attempts initialize once when it fails and leaves the quotes empty', async () => {
    let attempts = 0;
    const initialize = vi.fn(async () => {
      attempts += 1;
      // Capped so a regression fails the assertion instead of spinning the whole suite.
      if (attempts > 5) {
        return;
      }
      useQuoteStore.setState({ isLoading: true, error: null });
      await new Promise((resolve) => setTimeout(resolve, 0));
      useQuoteStore.setState({ isLoading: false, error: 'Failed to load quotes.', quotes: [] });
    });
    useQuoteStore.setState({
      quotes: [],
      isLoading: false,
      error: 'Failed to load quotes.',
      initialize,
    });

    render(<QuoteManagementPage />);
    await waitFor(() => expect(initialize).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(initialize).toHaveBeenCalledTimes(1);
  });

  // The already-loaded path returned before the ref was ever set, so the guard held only for
  // a page that started empty — deleting the last quote reopened the loop.
  it('holds the guard when the page started with quotes and then lost them', async () => {
    const initialize = vi.fn(async () => {});
    useQuoteStore.setState({
      quotes: [],
      isLoading: false,
      error: null,
      initialize,
    });
    useQuoteStore.setState({ quotes: [quoteFactory.build()] });

    const { rerender } = render(<QuoteManagementPage />);
    useQuoteStore.setState({ quotes: [] });
    rerender(<QuoteManagementPage />);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(initialize).not.toHaveBeenCalled();
  });
});

// The store answers whether the write landed; a failed one must leave the user's picks alone
// rather than making them re-select everything to retry.
describe('QuoteManagementPage bulk selection', () => {
  const mine = quoteFactory.build({ id: 'mine', isHidden: false });

  function bulkToolbar(): HTMLElement {
    return screen.getByRole('toolbar', { name: 'Bulk actions' });
  }

  async function selectOneQuote(): Promise<void> {
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all shown quotes' }));
  }

  function renderWith(bulkToggleHidden: Mock): void {
    useQuoteStore.setState({
      quotes: [mine],
      isLoading: false,
      error: null,
      initialize: vi.fn(async () => undefined),
      bulkToggleHidden,
    });
    render(<QuoteManagementPage />);
  }

  // A flipped argument here inverts a bulk action across the user's whole selection, and
  // nothing else in the suite reaches these handlers.
  it.each([
    ['Add to favorites', 'bulkToggleFavorite' as const, {} as Partial<Quote>, [['mine'], true]],
    [
      'Remove from favorites',
      'bulkToggleFavorite' as const,
      { isFavorite: true } as Partial<Quote>,
      [['mine'], false],
    ],
    ['Hide from new tabs', 'bulkToggleHidden' as const, {} as Partial<Quote>, [['mine'], true]],
    // Hidden quotes sit behind the Hidden filter, so this row switches to it first.
    [
      'Show on new tabs',
      'bulkToggleHidden' as const,
      { isHidden: true } as Partial<Quote>,
      [['mine'], false],
    ],
  ])(
    '%s calls the store with the argument that matches the button',
    async (label, method, seed, expected) => {
      const writer = vi.fn(async () => true);
      useQuoteStore.setState({
        quotes: [quoteFactory.build({ id: 'mine', isFavorite: false, isHidden: false, ...seed })],
        isLoading: false,
        error: null,
        initialize: vi.fn(async () => undefined),
        [method]: writer,
      });
      render(<QuoteManagementPage />);
      if (seed.isHidden === true) {
        fireEvent.click(screen.getByRole('button', { name: /^Hidden/ }));
      }
      await selectOneQuote();

      // Scoped: each quote row carries the same two favourite titles.
      fireEvent.click(within(bulkToolbar()).getByTitle(label));

      await waitFor(() => expect(writer).toHaveBeenCalledWith(...expected));
    }
  );

  it.each([
    ['keeps the selection when the write failed', false, '1 selected'],
    ['clears the selection once the write lands', true, null],
  ])('%s', async (_label, landed, stillSelected) => {
    const bulkToggleHidden = vi.fn(async () => landed);
    renderWith(bulkToggleHidden);
    await selectOneQuote();
    fireEvent.click(within(bulkToolbar()).getByTitle('Hide from new tabs'));

    await waitFor(() => expect(bulkToggleHidden).toHaveBeenCalledWith(['mine'], true));
    if (stillSelected === null) {
      await waitFor(() => expect(screen.queryByText('1 selected')).not.toBeInTheDocument());
    } else {
      await waitFor(() => expect(screen.getByText(stillSelected)).toBeInTheDocument());
    }
  });
});

describe('QuoteManagementPage selection across writes', () => {
  it('keeps the selection after a bulk favorite rewrites the list', async () => {
    const quote = quoteFactory.build({ id: 'mine', isFavorite: false, isHidden: false });
    const bulkToggleFavorite = vi.fn(async () => {
      useQuoteStore.setState({ quotes: [{ ...quote, isFavorite: true }] });
      return true;
    });
    useQuoteStore.setState({
      quotes: [quote],
      isLoading: false,
      error: null,
      initialize: vi.fn(async () => undefined),
      bulkToggleFavorite,
    });
    render(<QuoteManagementPage />);

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all shown quotes' }));
    fireEvent.click(
      within(screen.getByRole('toolbar', { name: 'Bulk actions' })).getByTitle('Add to favorites')
    );

    await waitFor(() => expect(bulkToggleFavorite).toHaveBeenCalled());
    expect(await screen.findByText('1 selected')).toBeInTheDocument();
  });
});

describe('QuoteManagementPage new-tab collections', () => {
  const stoics: QuoteCollection = {
    id: 'stoics',
    name: 'Stoics',
    createdAt: '2026-01-01T00:00:00Z',
  };
  const inStoics = quoteFactory.build({
    id: 'in',
    text: 'Inside the collection',
    collectionIds: ['stoics'],
  });
  const outside = quoteFactory.build({
    id: 'out',
    text: 'Outside the collection',
    collectionIds: [],
  });

  function renderWithRotation(setActiveCollectionIds: Mock = vi.fn()): void {
    useQuoteStore.setState({
      quotes: [inStoics, outside],
      collections: [stoics],
      activeCollectionIds: ['stoics'],
      setActiveCollectionIds,
      isLoading: false,
      error: null,
      initialize: vi.fn(async () => undefined),
    });
    render(<QuoteManagementPage />);
  }

  it('lists every quote even when new tabs are limited to a collection', () => {
    renderWithRotation();

    expect(screen.getByText(/Outside the collection/)).toBeInTheDocument();
  });

  it('clears the new-tab collections only from the button that says so', () => {
    const setActiveCollectionIds = vi.fn();
    renderWithRotation(setActiveCollectionIds);

    fireEvent.click(screen.getByRole('button', { name: 'Show All Collections on New Tabs' }));

    expect(setActiveCollectionIds).toHaveBeenCalledWith([]);
  });
});

describe('QuoteManagementPage delete rule', () => {
  const own = quoteFactory.build({ id: 'own', text: 'Mine to delete', isCustom: true });
  const seed = quoteFactory.build({ id: 'seed', text: 'A default quote', isCustom: false });

  beforeEach(() => {
    usePendingDeletes.setState({ ids: new Set() });
  });

  function renderWith(quotes: Quote[]): void {
    useQuoteStore.setState({
      quotes,
      isLoading: false,
      error: null,
      initialize: vi.fn(async () => undefined),
    });
    render(<QuoteManagementPage />);
  }

  async function selectAll(): Promise<HTMLElement> {
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all shown quotes' }));
    return screen.getByRole('toolbar', { name: 'Bulk actions' });
  }

  it('offers no bulk delete when only default quotes are selected', async () => {
    renderWith([seed]);

    const toolbar = await selectAll();

    expect(within(toolbar).queryByTitle('Delete your quotes')).toBeNull();
  });

  it('bulk deletes only your own quotes from a mixed selection', async () => {
    renderWith([own, seed]);

    fireEvent.click(within(await selectAll()).getByTitle('Delete your quotes'));

    await waitFor(() => expect(screen.queryByText(own.text, { exact: false })).toBeNull());
    expect(screen.getByText(seed.text, { exact: false })).toBeTruthy();
  });

  it('keeps the skipped default quotes selected and says they can only be hidden', async () => {
    renderWith([own, seed]);

    fireEvent.click(within(await selectAll()).getByTitle('Delete your quotes'));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.at(-1)?.message).toBe(
        'Deleting 1 quote. Default quotes can only be hidden'
      )
    );
    expect(screen.getByRole('checkbox', { name: new RegExp(seed.text) })).toBeChecked();
  });
});
