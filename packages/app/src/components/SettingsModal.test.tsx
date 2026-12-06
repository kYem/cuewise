import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fakeNotionHost } from '../notion/__fixtures__/notion-host.fixtures';
import { SettingsModal } from './SettingsModal';
import {
  createNotionSettingsSection,
  INTEGRATIONS_SECTION_ID,
} from './settings/NotionSettingsSection';

const integrations = createNotionSettingsSection(fakeNotionHost());

function activeHeading(name: string) {
  return screen.getByRole('heading', { level: 3, name });
}

describe('SettingsModal', () => {
  it('opens on the section it was asked for', () => {
    render(
      <SettingsModal
        isOpen
        onClose={vi.fn()}
        extraSections={[integrations]}
        initialSection={INTEGRATIONS_SECTION_ID}
      />
    );

    expect(activeHeading('Integrations')).toBeInTheDocument();
  });

  it('opens on the Timer section when none is asked for', () => {
    render(<SettingsModal isOpen onClose={vi.fn()} extraSections={[integrations]} />);

    expect(activeHeading('Timer')).toBeInTheDocument();
  });

  it('finds an editable row by its full label and its help text', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    const search = screen.getByRole('textbox', { name: 'Search settings' });
    for (const query of ['Auto-roll due tasks', 'move incomplete tasks']) {
      await user.clear(search);
      await user.type(search, query);
      expect(screen.getByRole('checkbox', { name: 'Auto-roll due tasks' })).toBeEnabled();
    }
  });

  it('opens on search, wraps Tab in both directions, and returns focus on close', async () => {
    const user = userEvent.setup();
    const props = { onClose: vi.fn() };
    const modal = (open: boolean) => (
      <>
        <button type="button">Open settings</button>
        <SettingsModal isOpen={open} {...props} />
      </>
    );
    const { rerender } = render(modal(false));
    const opener = screen.getByRole('button', { name: 'Open settings' });
    opener.focus();
    rerender(modal(true));

    const dialog = within(screen.getByRole('dialog', { name: 'Settings' }));
    expect(dialog.getByRole('textbox', { name: 'Search settings' })).toHaveFocus();
    const close = dialog.getByRole('button', { name: 'Close settings' });
    close.focus();
    await user.tab({ shift: true });
    expect(dialog.getByRole('button', { name: 'Customize timings' })).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    rerender(modal(false));
    expect(opener).toHaveFocus();
  });

  it('shows timing steppers on demand or directly in search results', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    const customize = screen.getByRole('button', { name: 'Customize timings' });
    const stepper = { name: 'Increase short break' };
    expect(screen.queryByRole('button', stepper)).not.toBeInTheDocument();
    await user.click(customize);
    expect(screen.getByRole('button', stepper)).toBeEnabled();
    await user.click(customize);
    await user.type(screen.getByRole('textbox', { name: 'Search settings' }), 'short break');
    expect(screen.getByRole('button', stepper)).toBeEnabled();
  });

  it('lands on the asked-for section again after a visit elsewhere', async () => {
    const user = userEvent.setup();
    const props = {
      onClose: vi.fn(),
      extraSections: [integrations],
      initialSection: INTEGRATIONS_SECTION_ID,
    };
    const { rerender } = render(<SettingsModal isOpen {...props} />);

    await user.click(screen.getByRole('button', { name: /Timer/ }));
    rerender(<SettingsModal isOpen={false} {...props} />);
    rerender(<SettingsModal isOpen {...props} />);

    expect(activeHeading('Integrations')).toBeInTheDocument();
  });
});
