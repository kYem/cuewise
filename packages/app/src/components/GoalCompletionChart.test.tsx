import { calculateGoalCompletionRate } from '@cuewise/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoalCompletionChart } from './GoalCompletionChart';

describe('GoalCompletionChart', () => {
  it('asks for a first goal instead of showing 0% rings', () => {
    render(<GoalCompletionChart data={calculateGoalCompletionRate([])} />);

    expect(screen.getByText('Set a goal to see how often you finish them.')).toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });
});
