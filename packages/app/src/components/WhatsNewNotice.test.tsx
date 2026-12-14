import { APP_LINKS, LATEST_RELEASE } from '@cuewise/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WhatsNewNotice } from './WhatsNewNotice';

describe('WhatsNewNotice', () => {
  it('links the release headline to the full release notes and counts the visit as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);

    const link = screen.getByRole('link', { name: `New in Cuewise: ${LATEST_RELEASE.headline}` });
    expect(link).toHaveAttribute('href', APP_LINKS.whatsNew);
    link.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(link);

    expect(onSeen).toHaveBeenCalledOnce();
  });

  it('counts dismissing as seen', async () => {
    const onSeen = vi.fn();
    render(<WhatsNewNotice onSeen={onSeen} />);

    await userEvent.click(screen.getByRole('button', { name: "Dismiss what's new" }));

    expect(onSeen).toHaveBeenCalledOnce();
  });
});
