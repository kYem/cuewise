import { APP_LINKS } from '@cuewise/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WhatsNewNotice } from './WhatsNewNotice';

describe('WhatsNewNotice', () => {
  it('links to the release page and counts opening it as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);

    const link = screen.getByRole('link', { name: 'See what changed' });
    expect(link).toHaveAttribute('href', APP_LINKS.whatsNew);
    link.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(link);

    expect(onSeen).toHaveBeenCalledOnce();
  });

  it('counts dismissing as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(onSeen).toHaveBeenCalledOnce();
  });
});
