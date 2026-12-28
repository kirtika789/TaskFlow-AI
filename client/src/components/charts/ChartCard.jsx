import { useState } from 'react';
import { downloadCsv } from '../../lib/csv.js';
import Card from '../ui/Card.jsx';

const actionClass = 'h-8 rounded-lg px-2 text-xs font-medium text-brand hover:bg-canvas';

export function DownloadLink({ title, columns, rows }) {
  return (
    <button
      type="button"
      onClick={() => downloadCsv(title, columns, rows)}
      aria-label={`Download ${title.toLowerCase()} as CSV`}
      className={actionClass}
    >
      Download CSV
    </button>
  );
}

/** A chart that can be switched to a table with the same numbers. The first cell names the row. */
export default function ChartCard({ title, subtitle, columns, rows, className = '', children }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={`flex min-w-0 flex-col p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1 sm:flex-nowrap">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {rows.length > 0 && (
          <div className="flex shrink-0">
            <button
              type="button"
              onClick={() => setAsTable(!asTable)}
              aria-label={`Show ${title.toLowerCase()} as a ${asTable ? 'chart' : 'table'}`}
              className={actionClass}
            >
              {asTable ? 'Show chart' : 'Show table'}
            </button>
            <DownloadLink
              title={title}
              columns={columns}
              rows={rows.map(([, ...cells]) => cells)}
            />
          </div>
        )}
      </div>
      {asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-muted">
                {columns.map((column, i) => (
                  <th
                    key={column}
                    scope="col"
                    className={`py-2 font-medium ${i === 0 ? 'text-left' : 'pl-4 text-right'}`}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(([id, name, ...values]) => (
                <tr key={id}>
                  <th scope="row" className="py-2 text-left font-normal break-words">
                    {name}
                  </th>
                  {values.map((value, i) => (
                    <td key={columns[i + 1]} className="py-2 pl-4 text-right tabular-nums">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </Card>
  );
}
