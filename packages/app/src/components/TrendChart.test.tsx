import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrendChart } from './TrendChart';

describe('TrendChart', () => {
  it('asks for a first goal instead of drawing an all-zero chart', () => {
    render(
      <TrendChart
        title="Daily Trends (Last 30 Days)"
        metric="goals"
        data={[{ label: '2026-12-12', goalsCompleted: 0, focusTime: 0, pomodorosCompleted: 0 }]}
      />
    );

    expect(screen.getByText('Complete a goal to start this trend.')).toBeInTheDocument();
    expect(screen.queryByText('Average')).not.toBeInTheDocument();
  });
});
