import { APP_LINKS } from '@cuewise/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { announcedRelease } from '../hooks/__fixtures__/whats-new.fixtures';
import { homeMenuProps } from './__fixtures__/home-menu.fixtures';
import { HomeMenu } from './HomeMenu';

const releaseRow = { name: new RegExp(`^What's new.*${announcedRelease.headline}`) };

describe('HomeMenu', () => {
  it('puts an unread release first, linking to the release notes', () => {
    render(<HomeMenu {...homeMenuProps} unreadRelease={announcedRelease} />);

    const [first] = screen.getAllByRole('menuitem');
    expect(first).toBe(screen.getByRole('menuitem', releaseRow));
    expect(first).toHaveAttribute('href', APP_LINKS.whatsNew);
  });

  it('marks the release read when its row is opened', async () => {
    const onReadRelease = vi.fn();
    render(
      <HomeMenu {...homeMenuProps} unreadRelease={announcedRelease} onReadRelease={onReadRelease} />
    );

    await userEvent.click(screen.getByRole('menuitem', releaseRow));

    expect(onReadRelease).toHaveBeenCalledOnce();
  });

  it('has no release row once the release is read', () => {
    render(<HomeMenu {...homeMenuProps} />);

    expect(screen.queryByRole('menuitem', releaseRow)).not.toBeInTheDocument();
  });

  it('lists the help destinations under Help', async () => {
    render(<HomeMenu {...homeMenuProps} />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Help' }));

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Help',
      "What's new",
      'Shortcuts?',
      'Support',
      'Request a feature',
    ]);
  });

  it('marks the release read when it is opened from Help', async () => {
    const onReadRelease = vi.fn();
    render(
      <HomeMenu {...homeMenuProps} unreadRelease={announcedRelease} onReadRelease={onReadRelease} />
    );

    await userEvent.click(screen.getByRole('menuitem', { name: 'Help' }));
    await userEvent.click(screen.getByRole('menuitem', { name: "What's new" }));

    expect(onReadRelease).toHaveBeenCalledOnce();
  });

  it('keeps keyboard focus in the menu when Help opens', async () => {
    render(<HomeMenu {...homeMenuProps} />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Help' }));

    expect(screen.getByRole('menu', { name: 'Help' })).toHaveFocus();
  });

  it('goes back from Help to the menu', async () => {
    render(<HomeMenu {...homeMenuProps} />);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Help' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Back to menu' }));

    expect(screen.getByRole('menuitem', { name: 'Goals' })).toBeInTheDocument();
  });
});
