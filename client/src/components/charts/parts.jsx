/** Shared look of every chart: quiet axes, readable text, one tooltip style. */
export const axisText = { fontSize: 12, fill: 'var(--color-muted)' };

export function ChartTooltip({ active, payload, label, title }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 max-w-56 break-words text-muted">
        {title ? title(payload[0].payload) : label}
      </p>
      {payload.map(({ dataKey, name, value, color }) => (
        <p key={dataKey} className="flex items-center gap-2">
          <span className="h-0.5 w-3 rounded" style={{ background: color }} aria-hidden="true" />
          <span className="font-semibold tabular-nums">{value}</span>
          <span className="text-muted">{name}</span>
        </p>
      ))}
    </div>
  );
}

export function ChartLegend({ items }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(({ label, color }) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: color }} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}
