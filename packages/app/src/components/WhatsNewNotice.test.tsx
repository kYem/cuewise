import { APP_LINKS, LATEST_RELEASE } from '@cuewise/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WhatsNewNotice } from './WhatsNewNotice';

describe('WhatsNewNotice', () => {
  it('opens the release highlights on the new tab, with the full history a link away', async () => {
    render(<WhatsNewNotice onSeen={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'See what changed' }));

    const panel = screen.getByRole('dialog', { name: "What's new" });
    expect(panel).toHaveTextContent(LATEST_RELEASE.items[0].text);
    expect(panel).not.toHaveTextContent(LATEST_RELEASE.items[4]?.text ?? '');
    expect(
      screen.getByRole('link', { name: `See all ${LATEST_RELEASE.items.length} changes` })
    ).toHaveAttribute('href', APP_LINKS.whatsNew);
  });

  it('counts trying a change from the panel as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);
    await userEvent.click(screen.getByRole('button', { name: 'See what changed' }));

    const firstTry = LATEST_RELEASE.items.find((item) => item.tryIt)?.tryIt;
    expect(firstTry).toBeDefined();
    const tryIt = screen.getAllByRole('link', { name: firstTry?.label })[0];
    expect(tryIt).toHaveAttribute('href', firstTry?.href);
    tryIt.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(tryIt);

    expect(onSeen).toHaveBeenCalledOnce();
  });

  it('counts closing the panel as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);
    await userEvent.click(screen.getByRole('button', { name: 'See what changed' }));

    await userEvent.keyboard('{Escape}');

    expect(onSeen).toHaveBeenCalledOnce();
  });

  it('counts dismissing as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(onSeen).toHaveBeenCalledOnce();
  });
});
