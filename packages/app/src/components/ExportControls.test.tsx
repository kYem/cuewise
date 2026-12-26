import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExportControls } from './ExportControls';

describe('ExportControls', () => {
  it('exports analytics as JSON', async () => {
    const onExportJSON = vi.fn();
    render(<ExportControls onExportJSON={onExportJSON} onExportCSV={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /^Analytics/ }));

    expect(onExportJSON).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Daily trends', 'daily'],
    ['Weekly trends', 'weekly'],
    ['Monthly trends', 'monthly'],
    ['Goals', 'goals'],
    ['Pomodoro sessions', 'pomodoros'],
  ])('exports %s as CSV', async (label, type) => {
    const onExportCSV = vi.fn();
    render(<ExportControls onExportJSON={vi.fn()} onExportCSV={onExportCSV} />);

    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));

    expect(onExportCSV).toHaveBeenCalledWith(type);
  });
});
