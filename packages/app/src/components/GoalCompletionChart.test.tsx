import { calculateGoalCompletionRate } from '@cuewise/shared';
import { completedGoalFactory, goalFactory } from '@cuewise/test-utils';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoalCompletionChart } from './GoalCompletionChart';

describe('GoalCompletionChart', () => {
  it('asks for a first goal instead of showing 0% rings', () => {
    render(<GoalCompletionChart data={calculateGoalCompletionRate([])} />);

    expect(screen.getByText('Set a goal to see how often you finish them.')).toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });

  it('shows the rate for each period and what is left', () => {
    const goals = [completedGoalFactory.build(), goalFactory.build()];

    render(<GoalCompletionChart data={calculateGoalCompletionRate(goals)} />);

    expect(screen.getAllByText('50%')).toHaveLength(3);
    expect(screen.getByText('1 completed · 1 remaining of 2 goals')).toBeInTheDocument();
  });
});
