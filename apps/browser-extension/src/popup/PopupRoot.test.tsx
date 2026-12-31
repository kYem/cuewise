import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { draftHasContent } from '../capture/capture-draft';
import { email, GMAIL, offerInboxes, seedInbox } from '../inbox/__fixtures__/inbox-state.fixtures';
import {
  createFakeApi,
  GLOSSARY_DRAFT,
  UNSCRIPTABLE_DRAFT,
} from './__fixtures__/capture-popup.fixtures';
import { noPrompts } from './__fixtures__/overview.fixtures';
import { PopupRoot } from './PopupRoot';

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

  it('falls back to the overview when the draft cannot be loaded', async () => {
    const api = createFakeApi(UNSCRIPTABLE_DRAFT);
    api.loadDraft.mockRejectedValueOnce(new Error('cannot script this page'));

    render(<PopupRoot api={api} />);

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

  it('keeps an edit made just before Back when capture reopens', async () => {
    const api = createFakeApi(UNSCRIPTABLE_DRAFT);
    render(<PopupRoot api={api} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save a concept or quote' }));
    const term = await screen.findByLabelText('Term');

    fireEvent.change(term, { target: { value: 'Saga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save a concept or quote' }));

    expect(await screen.findByLabelText('Term')).toHaveValue('Saga');
    expect(api.persistDraft).not.toHaveBeenCalled();
  });

  it('keeps Back disabled while a save is in flight', async () => {
    const api = createFakeApi(GLOSSARY_DRAFT);
    api.save.mockImplementation(() => new Promise(() => {}));
    render(<PopupRoot api={api} />);

    await userEvent.click(await screen.findByRole('button', { name: /^Save/ }));

    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  });

  it('discards the stored draft on Back', async () => {
    const api = createFakeApi({ ...UNSCRIPTABLE_DRAFT, term: 'Saga' });
    render(<PopupRoot api={api} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));

    expect(api.discardDraft).toHaveBeenCalledOnce();
  });
});
