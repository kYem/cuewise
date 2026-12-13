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

  it('draws the chart with its figures once the series has values', () => {
    render(
      <TrendChart
        title="Daily Trends (Last 30 Days)"
        metric="goals"
        data={[{ label: '2026-12-12', goalsCompleted: 2, focusTime: 0, pomodorosCompleted: 0 }]}
      />
    );

    expect(screen.getByText('Average')).toBeInTheDocument();
    expect(screen.queryByText('Complete a goal to start this trend.')).not.toBeInTheDocument();
  });

  it('shows the empty message rather than averages for a series with no points', () => {
    render(<TrendChart title="Weekly Trends (Last 12 Weeks)" metric="focus" data={[]} />);

    expect(screen.getByText('Finish a Pomodoro to start this trend.')).toBeInTheDocument();
  });
});
