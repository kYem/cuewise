import { formatFocusTime } from '@cuewise/shared';
import type { ChartConfig } from '@cuewise/ui';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@cuewise/ui';
import { format, parseISO } from 'date-fns';
import { TrendingUp } from 'lucide-react';
import type React from 'react';
import { Bar, BarChart, CartesianGrid, type TooltipValueType, XAxis, YAxis } from 'recharts';

interface DataPoint {
  label: string;
  goalsCompleted: number;
  focusTime: number;
  pomodorosCompleted: number;
}

interface TrendChartProps {
  title: string;
  data: DataPoint[];
  metric: 'goals' | 'focus' | 'pomodoros';
}

const chartConfigs: Record<string, ChartConfig> = {
  goals: {
    goalsCompleted: {
      label: 'Goals Completed',
      color: 'var(--chart-1)',
    },
  },
  focus: {
    focusTime: {
      label: 'Focus Time',
      color: 'var(--chart-2)',
    },
  },
  pomodoros: {
    pomodorosCompleted: {
      label: 'Pomodoros',
      color: 'var(--chart-3)',
    },
  },
};

const EMPTY_MESSAGES: Record<TrendChartProps['metric'], string> = {
  goals: 'Complete a goal to start this trend.',
  focus: 'Finish a Pomodoro to start this trend.',
  pomodoros: 'Finish a Pomodoro to start this trend.',
};

// Format date to abbreviated form for chart labels (e.g., "Nov 9")
const formatChartDate = (dateStr: string): string => {
  try {
    return format(parseISO(dateStr), 'MMM d');
  } catch {
    return dateStr;
  }
};

export const TrendChart: React.FC<TrendChartProps> = ({ title, data, metric }) => {
  const values = data.map((d) => {
    switch (metric) {
      case 'goals':
        return d.goalsCompleted;
      case 'focus':
        return d.focusTime;
      case 'pomodoros':
        return d.pomodorosCompleted;
      default:
        return 0;
    }
  });

  const total = values.reduce((sum, v) => sum + v, 0);
  if (total === 0) {
    return (
      <div className="bg-surface rounded-xl shadow-lg p-8">
        <h2 className="text-xl font-bold text-primary mb-6 flex items-center gap-3">
          <TrendingUp className="w-6 h-6 text-primary-600" />
          {title}
        </h2>
        <p className="py-6 text-center text-sm text-secondary">{EMPTY_MESSAGES[metric]}</p>
      </div>
    );
  }
  const average = total / values.length;
  const trend = values.length > 1 ? values[values.length - 1] - values[0] : 0;

  // Format value for display
  const formatValue = (value: number): string => {
    if (metric === 'focus') {
      return formatFocusTime(value);
    }
    return value.toString();
  };

  // Get the data key based on metric
  const dataKey =
    metric === 'goals' ? 'goalsCompleted' : metric === 'focus' ? 'focusTime' : 'pomodorosCompleted';

  // Get the chart config for this metric
  const chartConfig = chartConfigs[metric];

  // Custom tooltip formatter; recharts 3 widens the value to TooltipValueType | undefined.
  const tooltipFormatter = (value: TooltipValueType | undefined) => {
    const numValue = typeof value === 'number' ? value : Number(value);
    return formatValue(numValue);
  };

  return (
    <div className="bg-surface rounded-xl shadow-lg p-8">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 mb-6">
        <h2 className="text-xl font-bold text-primary flex items-center gap-3">
          <TrendingUp className="w-6 h-6 text-primary-600" />
          {title}
        </h2>
        <div className="flex gap-5 whitespace-nowrap text-sm">
          <div className="text-center">
            <div className="text-secondary">Average</div>
            <div className="font-bold text-primary">{formatValue(Math.round(average))}</div>
          </div>
          <div className="text-center">
            <div className="text-secondary">Total</div>
            <div className="font-bold text-primary">{formatValue(total)}</div>
          </div>
          <div className="text-center">
            <div className="text-secondary">Trend</div>
            <div className={`font-bold ${trend >= 0 ? 'text-success' : 'text-error'}`}>
              {trend >= 0 ? '+' : ''}
              {formatValue(trend)}
            </div>
          </div>
        </div>
      </div>

      <ChartContainer config={chartConfig} className="h-64 min-h-[16rem] w-full">
        <BarChart
          data={data}
          margin={{ top: 20, right: 20, left: 10, bottom: 20 }}
          accessibilityLayer
        >
          <CartesianGrid vertical={false} className="stroke-border" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={formatChartDate}
            className="text-xs fill-secondary"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={(value) =>
              metric === 'focus' ? `${Math.round(value / 60)}m` : String(value)
            }
            className="text-xs fill-secondary"
          />
          <ChartTooltip content={<ChartTooltipContent formatter={tooltipFormatter} />} />
          <Bar dataKey={dataKey} fill={`var(--color-${dataKey})`} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartContainer>
    </div>
  );
};
