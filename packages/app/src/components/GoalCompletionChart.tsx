import type { GoalCompletionRate } from '@cuewise/shared';
import type { ChartConfig } from '@cuewise/ui';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@cuewise/ui';
import { Target } from 'lucide-react';
import type React from 'react';
import { PolarAngleAxis, RadialBar, RadialBarChart } from 'recharts';

interface GoalCompletionChartProps {
  data: GoalCompletionRate;
}

const chartConfig = {
  overall: {
    label: 'Overall',
    color: 'var(--chart-1)',
  },
  thisWeek: {
    label: 'This Week',
    color: 'var(--chart-2)',
  },
  thisMonth: {
    label: 'This Month',
    color: 'var(--chart-3)',
  },
} satisfies ChartConfig;

function goalCount(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'goal' : 'goals'}`;
}

interface RateRingProps {
  name: keyof typeof chartConfig;
  stats: Pick<GoalCompletionRate, 'completionRate' | 'completedGoals' | 'totalGoals'>;
}

function RateRing({ name, stats }: RateRingProps) {
  const { completionRate: rate, completedGoals: completed, totalGoals: total } = stats;
  return (
    <div className="flex flex-col items-center">
      <ChartContainer config={chartConfig} className="h-40 min-h-[10rem] w-40 aspect-square">
        <RadialBarChart
          data={[{ name, value: rate, fill: `var(--color-${name})` }]}
          startAngle={90}
          endAngle={-270}
          innerRadius="72%"
          outerRadius="100%"
        >
          <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
          <RadialBar
            background={{ fill: 'var(--color-surface-variant)' }}
            dataKey="value"
            cornerRadius={10}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value) => `${Number(value).toFixed(0)}%`}
                hideLabel
              />
            }
          />
        </RadialBarChart>
      </ChartContainer>
      <div className="mt-4 text-center">
        <div className="text-3xl font-semibold tabular-nums text-primary">{rate.toFixed(0)}%</div>
        <div className="mt-1 text-sm text-secondary">{chartConfig[name].label}</div>
        <div className="mt-1 text-xs text-tertiary">
          {completed.toLocaleString()} of {goalCount(total)}
        </div>
      </div>
    </div>
  );
}

export const GoalCompletionChart: React.FC<GoalCompletionChartProps> = ({ data }) => (
  <div className="bg-surface rounded-xl shadow-lg p-8">
    <h2 className="text-xl font-bold text-primary mb-6 flex items-center gap-3">
      <Target className="w-6 h-6 text-primary-600" />
      Goal Completion Rate
    </h2>

    {data.totalGoals === 0 ? (
      <p className="py-6 text-center text-sm text-secondary">
        Set a goal to see how often you finish them.
      </p>
    ) : (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
          <RateRing name="overall" stats={data} />
          <RateRing name="thisWeek" stats={data.thisWeek} />
          <RateRing name="thisMonth" stats={data.thisMonth} />
        </div>
        <p className="mt-8 border-t border-border pt-6 text-center text-sm text-secondary">
          {data.completedGoals.toLocaleString()} completed ·{' '}
          {(data.totalGoals - data.completedGoals).toLocaleString()} remaining of{' '}
          {goalCount(data.totalGoals)}
        </p>
      </>
    )}
  </div>
);
