import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { plural } from '../../lib/format.js';
import ChartCard from './ChartCard.jsx';
import { axisText, ChartLegend, ChartTooltip } from './parts.jsx';

const MAX_BARS = 10;
const COMPLETED = { label: 'Completed', color: 'var(--color-chart-completed)' };
const OPEN = { label: 'Still open', color: 'var(--color-chart-rest)' };
const shorten = (name) => (name.length > 14 ? `${name.slice(0, 13)}…` : name);

export default function MembersChart({ members, unassigned }) {
  const data = members.map(({ user, ...counts }) => ({ id: user.id, name: user.name, ...counts }));
  const spare = unassigned.open > 0 && ` ${plural(unassigned.open, 'open task')} unassigned.`;
  const hidden = data.length > MAX_BARS && ` Top ${MAX_BARS} shown; the table lists everyone.`;
  return (
    <ChartCard
      title="Work by person"
      subtitle={[`Finished tasks count for whoever finished them.`, spare, hidden]
        .filter(Boolean)
        .join('')}
      columns={['Person', 'Completed', 'Open', 'Overdue']}
      rows={data.map(({ id, name, completed, open, overdue }) => [
        id,
        name,
        completed,
        open,
        overdue,
      ])}
    >
      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No tasks are assigned to anyone yet.</p>
      ) : (
        <>
          <ChartLegend items={[COMPLETED, OPEN]} />
          <ResponsiveContainer width="100%" height={Math.min(data.length, MAX_BARS) * 40 + 32}>
            <BarChart
              data={data.slice(0, MAX_BARS)}
              layout="vertical"
              margin={{ top: 4, right: 16, bottom: 0, left: 0 }}
            >
              <XAxis
                type="number"
                allowDecimals={false}
                tick={axisText}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                type="category"
                dataKey="id"
                tickFormatter={(id) => shorten(data.find((person) => person.id === id)?.name ?? '')}
                width={104}
                tick={axisText}
                tickLine={false}
                axisLine={{ stroke: 'var(--color-line)' }}
              />
              <Tooltip
                content={<ChartTooltip title={(person) => person.name} />}
                cursor={{ fill: 'var(--color-canvas)' }}
              />
              {[
                { key: 'completed', ...COMPLETED },
                { key: 'open', ...OPEN },
              ].map(({ key, label, color }) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={label.toLowerCase()}
                  stackId="tasks"
                  fill={color}
                  // The surface colour makes the small gap between the two parts.
                  stroke="var(--color-surface)"
                  strokeWidth={2}
                  barSize={20}
                  radius={key === 'open' ? [0, 4, 4, 0] : 0}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </>
      )}
    </ChartCard>
  );
}
