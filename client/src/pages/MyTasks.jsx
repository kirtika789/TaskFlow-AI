import { ListChecks } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { fetchAllPages, fetchMyTasks } from '../api/tasks.js';
import ExportTasks from '../components/tasks/ExportTasks.jsx';
import TaskFilters from '../components/tasks/TaskFilters.jsx';
import TaskList from '../components/tasks/TaskList.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { EmptyState, LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { useWorkChanges } from '../hooks/useLive.js';
import { NO_FILTERS } from '../lib/work.js';

const PAGE_SIZE = 25;
const SORTS = {
  dueDate: { sort: 'dueDate', order: 'asc' },
  newest: { sort: 'createdAt', order: 'desc' },
  oldest: { sort: 'createdAt', order: 'asc' },
};

export default function MyTasks() {
  const [query, setQuery] = useState({
    ...NO_FILTERS,
    sort: 'dueDate',
    showDone: false,
    page: 1,
  });
  const q = useDebounced(query.q.trim());
  const { status, priority, sort, showDone, page } = query;

  const search = useMemo(
    () => ({
      q: q || undefined,
      status: status || undefined,
      priority: priority || undefined,
      // Choosing "Done" in the filter should show done tasks whatever the checkbox says.
      open: showDone || status === 'DONE' ? undefined : true,
      ...SORTS[sort],
    }),
    [q, status, priority, sort, showDone],
  );
  const load = useCallback(
    () => fetchMyTasks({ ...search, page, pageSize: PAGE_SIZE }),
    [search, page],
  );
  const { loading, data, error, reload, refresh } = useAsync(load);
  useWorkChanges(refresh);
  const change = (update) => setQuery((current) => ({ ...current, ...update, page: 1 }));
  const filtered = q || status || priority;

  return (
    <>
      <PageHeader title="My Tasks" description="Work assigned to you, across every project." />
      <TaskFilters filters={query} onChange={change}>
        <select
          aria-label="Sort tasks"
          value={sort}
          onChange={(event) => change({ sort: event.target.value })}
          className="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
        >
          <option value="dueDate">Sort by deadline</option>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
        <label className="flex h-10 items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            checked={showDone}
            onChange={(event) => change({ showDone: event.target.checked })}
            className="size-4 accent-brand"
          />
          Show done
        </label>
        <ExportTasks
          name="My tasks"
          getTasks={() => fetchAllPages(fetchMyTasks, search)}
          disabled={!data?.total}
        />
      </TaskFilters>

      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data?.tasks.length === 0 && (
        <EmptyState
          icon={ListChecks}
          title={filtered ? 'No matching tasks' : 'Nothing to do right now'}
          description={
            filtered
              ? 'Try different filters.'
              : 'Tasks appear here when someone assigns them to you.'
          }
        />
      )}
      {data?.tasks.length > 0 && (
        <TaskList
          showProject
          tasks={data.tasks}
          renderTitle={(task) => (
            <Link
              to={`/projects/${task.projectId}?task=${task.id}`}
              className="after:absolute after:inset-0"
            >
              {task.title}
            </Link>
          )}
        />
      )}
      {data && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={data.total}
          onChange={(next) => setQuery({ ...query, page: next })}
        />
      )}
    </>
  );
}
