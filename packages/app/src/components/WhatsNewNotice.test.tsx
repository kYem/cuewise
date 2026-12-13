import { APP_LINKS, WHATS_NEW } from '@cuewise/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WhatsNewNotice } from './WhatsNewNotice';

describe('WhatsNewNotice', () => {
  it('opens the release highlights on the new tab, with the full history a link away', async () => {
    render(<WhatsNewNotice onSeen={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'See what changed' }));

    const panel = screen.getByRole('dialog', {
      name: `What's new in ${WHATS_NEW.release.version}`,
    });
    expect(panel).toHaveTextContent(WHATS_NEW.release.items[0].text);
    expect(screen.getByRole('link', { name: /See all|Full release history/ })).toHaveAttribute(
      'href',
      APP_LINKS.whatsNew
    );
  });

  it('counts trying a change from the panel as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);
    await userEvent.click(screen.getByRole('button', { name: 'See what changed' }));

    const tryIt = screen.getByRole('link', { name: 'Try it' });
    expect(tryIt).toHaveAttribute('href', '#settings/background');
    tryIt.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(tryIt);

    expect(onSeen).toHaveBeenCalledOnce();
  });

  it('counts dismissing as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(onSeen).toHaveBeenCalledOnce();
  });
});
