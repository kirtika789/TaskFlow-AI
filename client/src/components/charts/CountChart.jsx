import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartCard from './ChartCard.jsx';
import { axisText, ChartTooltip } from './parts.jsx';

const COLOR = 'var(--color-chart-completed)';

/** Horizontal bars for how many tasks fall in each group, in the groups' own order. */
export default function CountChart({ title, subtitle, groups, counts }) {
  const data = Object.entries(groups).map(([key, { label }]) => ({
    key,
    label,
    count: counts[key],
  }));
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      columns={['Group', 'Tasks']}
      rows={data.map(({ key, label, count }) => [key, label, count])}
    >
      <ResponsiveContainer width="100%" height={data.length * 40 + 8}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 0 }}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="label"
            width={84}
            tick={axisText}
            tickLine={false}
            axisLine={{ stroke: 'var(--color-line)' }}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-canvas)' }} />
          <Bar
            dataKey="count"
            name="tasks"
            fill={COLOR}
            barSize={18}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          >
            <LabelList dataKey="count" position="right" fill="var(--color-ink)" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
