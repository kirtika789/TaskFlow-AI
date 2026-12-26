import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { fetchPlans } from '../../api/ai.js';
import { useAsync } from '../../hooks/useAsync.js';
import { formatTime, plural } from '../../lib/format.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import { LoadError, Loading } from '../ui/States.jsx';

const FAILURES = {
  AI_RATE_LIMITED: 'Failed: limit reached',
  AI_UNAVAILABLE: 'Failed: service busy',
  AI_TIMEOUT: 'Failed: took too long',
  AI_BLOCKED: 'Declined by the AI service',
  AI_KEY_REJECTED: 'Failed: key rejected',
  AI_INVALID_RESPONSE: 'Failed: unreadable answer',
};

function describe({ status, errorCode, taskCount, addedCount, project }) {
  if (status !== 'SUCCESS') return FAILURES[errorCode] ?? 'Failed';
  if (addedCount === 0) return `${plural(taskCount, 'suggestion')}, none added`;
  return `${addedCount} of ${taskCount} added${project ? ` to ${project.name}` : ''}`;
}

/** Remount with a new key to show the latest attempts. */
export default function PlanHistory({ currentId }) {
  const [page, setPage] = useState(1);
  const load = useCallback(() => fetchPlans(page), [page]);
  const { loading, data, error, reload } = useAsync(load);
  const pages = data ? Math.ceil(data.total / data.pageSize) : 1;

  return (
    <Card aria-labelledby="history-heading" className="p-5">
      <h2 id="history-heading" className="mb-2 font-semibold">
        History
      </h2>
      {loading && <Loading className="py-4" />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data?.items.length === 0 && (
        <p className="text-sm text-muted">Your past requests appear here.</p>
      )}
      <ul className="divide-y divide-line">
        {data?.items.map((item) => {
          const ok = item.status === 'SUCCESS';
          return (
            <li key={item.id} className="relative py-3">
              <p className="line-clamp-2 text-sm font-medium break-words">
                {ok ? (
                  <Link
                    to={`/assistant?plan=${item.id}`}
                    aria-current={item.id === currentId ? 'page' : undefined}
                    className="after:absolute after:inset-0 hover:text-brand aria-[current=page]:text-brand"
                  >
                    {item.prompt}
                  </Link>
                ) : (
                  item.prompt
                )}
              </p>
              <p className={`mt-0.5 text-xs ${ok ? 'text-muted' : 'text-danger'}`}>
                {describe(item)}
              </p>
              <p className="mt-0.5 text-xs text-muted">{formatTime(item.createdAt)}</p>
            </li>
          );
        })}
      </ul>
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-between text-xs text-muted">
          <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          {page} of {pages}
          <Button variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Older
          </Button>
        </div>
      )}
    </Card>
  );
}
