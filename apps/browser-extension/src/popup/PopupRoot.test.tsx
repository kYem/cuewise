import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { email, GMAIL, offerInboxes, seedInbox } from '../inbox/__fixtures__/inbox-state.fixtures';
import {
  createFakeApi,
  GLOSSARY_DRAFT,
  lastPersistedDraft,
  UNSCRIPTABLE_DRAFT,
} from './__fixtures__/capture-popup.fixtures';
import { noPrompts } from './__fixtures__/overview.fixtures';
import { draftHasContent, PopupRoot } from './PopupRoot';

beforeEach(() => {
  noPrompts();
  offerInboxes(GMAIL);
});

describe('draftHasContent', () => {
  it.each([
    [GLOSSARY_DRAFT, true],
    [UNSCRIPTABLE_DRAFT, false],
    [{ ...UNSCRIPTABLE_DRAFT, text: '  \n ' }, false],
    [{ ...UNSCRIPTABLE_DRAFT, term: 'Saga' }, true],
  ])('reads %o as %s', (draft, expected) => {
    expect(draftHasContent(draft)).toBe(expected);
  });
});

describe('PopupRoot', () => {
  it('opens the capture form for selected text', async () => {
    render(<PopupRoot api={createFakeApi(GLOSSARY_DRAFT)} />);

    expect(await screen.findByLabelText('Term')).toHaveValue('Idempotence');
  });

  it('leaves a resumed capture for the overview with Back', async () => {
    render(<PopupRoot api={createFakeApi({ ...UNSCRIPTABLE_DRAFT, term: 'Saga' })} />);

    expect(await screen.findByLabelText('Term')).toHaveValue('Saga');
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByText('All clear')).toBeInTheDocument();
  });

  it('opens the overview when nothing is selected', async () => {
    render(<PopupRoot api={createFakeApi(UNSCRIPTABLE_DRAFT)} />);

    expect(await screen.findByText('All clear')).toBeInTheDocument();
  });

  it('goes to capture and back to the same overview', async () => {
    await seedInbox('gmail', [email('g1', 1)]);
    render(<PopupRoot api={createFakeApi(UNSCRIPTABLE_DRAFT)} />);
    await screen.findByRole('link', { name: /Subject g1/ });

    await userEvent.click(screen.getByRole('button', { name: 'Save a concept or quote' }));
    expect(await screen.findByLabelText('Term')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByRole('link', { name: /^New:.*Subject g1/ })).toBeVisible();
    expect(screen.queryByLabelText('Term')).not.toBeInTheDocument();
  });

  it('keeps an edit made before Back when capture reopens', async () => {
    const api = createFakeApi(UNSCRIPTABLE_DRAFT);
    render(<PopupRoot api={api} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save a concept or quote' }));
    await userEvent.type(await screen.findByLabelText('Term'), 'Saga');
    await vi.waitFor(() => expect(lastPersistedDraft(api)?.term).toBe('Saga'));

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save a concept or quote' }));

    expect(await screen.findByLabelText('Term')).toHaveValue('Saga');
  });

  it('forgets the stored draft on Back, so the next click opens the overview', async () => {
    const api = createFakeApi({ ...UNSCRIPTABLE_DRAFT, term: 'Saga' });
    render(<PopupRoot api={api} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));

    expect(api.discardDraft).toHaveBeenCalledOnce();
  });
});
