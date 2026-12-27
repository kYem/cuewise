import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrendChart } from './TrendChart';

describe('TrendChart', () => {
  it('says no goals were completed instead of drawing an all-zero chart', () => {
    render(
      <TrendChart
        title="Daily Trends (Last 30 Days)"
        metric="goals"
        data={[{ label: '2026-12-12', goalsCompleted: 0, focusTime: 0, pomodorosCompleted: 0 }]}
      />
    );

    expect(screen.getByText('No goals completed in this period.')).toBeInTheDocument();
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
    expect(screen.queryByText('No goals completed in this period.')).not.toBeInTheDocument();
  });

  it.each([
    { goals: [1, 0], average: '0.5' },
    { goals: [1, ...Array(29).fill(0)], average: '<0.1' },
    { goals: [24, 25], average: '25' },
  ])('shows a daily average of $average', ({ goals, average }) => {
    const data = goals.map((goalsCompleted, day) => ({
      label: `2026-12-${String(day + 1).padStart(2, '0')}`,
      goalsCompleted,
      focusTime: 0,
      pomodorosCompleted: 0,
    }));

    render(<TrendChart title="Daily Trends (Last 30 Days)" metric="goals" data={data} />);

    expect(screen.getByText('Average').nextElementSibling).toHaveTextContent(average);
  });

  it('shows the empty message rather than averages for a series with no points', () => {
    render(<TrendChart title="Weekly Trends (Last 12 Weeks)" metric="focus" data={[]} />);

    expect(screen.getByText('No focus time in this period.')).toBeInTheDocument();
  });
});
