import { calculatePomodoroHeatmap } from '@cuewise/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PomodoroHeatmap } from './PomodoroHeatmap';

describe('PomodoroHeatmap', () => {
  it('asks for a first Pomodoro instead of drawing empty charts', () => {
    render(<PomodoroHeatmap data={calculatePomodoroHeatmap([])} />);

    expect(screen.getByText('Finish a Pomodoro to see when you focus best.')).toBeInTheDocument();
    expect(screen.queryByText(/Most productive hours/)).not.toBeInTheDocument();
  });
});
