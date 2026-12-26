import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDay, formatShortDay } from '../../lib/format.js';
import ChartCard from './ChartCard.jsx';
import { axisText, ChartLegend, ChartTooltip } from './parts.jsx';

const SERIES = [
  { key: 'created', label: 'Created', color: 'var(--color-chart-created)' },
  { key: 'completed', label: 'Completed', color: 'var(--color-chart-completed)' },
];

export default function TrendChart({ weeks }) {
  return (
    <ChartCard
      title="Weekly trend"
      subtitle="Tasks created and completed. The last point is the current week, so far."
      columns={['Week starting', 'Created', 'Completed']}
      rows={weeks.map(({ week, created, completed }) => [
        week,
        formatDay(week),
        created,
        completed,
      ])}
    >
      <ChartLegend items={SERIES} />
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={weeks} margin={{ top: 8, right: 20, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis
            dataKey="week"
            tickFormatter={formatShortDay}
            tick={axisText}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-line)' }}
            tickMargin={8}
          />
          <YAxis
            allowDecimals={false}
            width={32}
            tick={axisText}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            content={<ChartTooltip title={({ week }) => `Week of ${formatDay(week)}`} />}
            cursor={{ stroke: 'var(--color-muted)', strokeWidth: 1 }}
          />
          {SERIES.map(({ key, label, color }) => (
            <Line
              key={key}
              dataKey={key}
              name={label.toLowerCase()}
              stroke={color}
              strokeWidth={2}
              dot={{ r: 4, fill: color, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              activeDot={{ r: 5, fill: color, stroke: 'var(--color-surface)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
