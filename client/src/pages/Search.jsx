import { SearchX } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { fetchSearchOptions, searchTasks } from '../api/insights.js';
import { fetchAllPages } from '../api/tasks.js';
import ExportTasks from '../components/tasks/ExportTasks.jsx';
import TaskFilters from '../components/tasks/TaskFilters.jsx';
import TaskList from '../components/tasks/TaskList.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { EmptyState, LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { useWorkChanges } from '../hooks/useLive.js';
import { addDays, localToday } from '../lib/calendar.js';
import { plural } from '../lib/format.js';
import { textMatches } from '../lib/work.js';

const PAGE_SIZE = 25;
const SORTS = {
  dueDate: { label: 'Sort by deadline', sort: 'dueDate', order: 'asc' },
  newest: { label: 'Newest first', sort: 'createdAt', order: 'desc' },
  oldest: { label: 'Oldest first', sort: 'createdAt', order: 'asc' },
};
/** Dates are worked out here, so "today" is the same as in the rest of the page. */
const DUE = {
  overdue: { label: 'Overdue', query: (today) => ({ open: true, dueTo: addDays(today, -1) }) },
  today: { label: 'Due today', query: (today) => ({ dueFrom: today, dueTo: today }) },
  week: {
    label: 'Due within 7 days',
    query: (today) => ({ dueFrom: today, dueTo: addDays(today, 6) }),
  },
  none: { label: 'No deadline', query: () => ({ noDueDate: true }) },
};
const selectClass = 'h-10 max-w-48 rounded-lg border border-line bg-surface px-3 text-sm';

/** Filters are kept in the address, so a search can be bookmarked and survives going back. */
export default function Search() {
  const [params, setParams] = useSearchParams();
  const value = (name) => params.get(name) ?? '';
  const change = (updates) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('page');
        for (const [name, text] of Object.entries(updates)) {
          if (text) next.set(name, text);
          else next.delete(name);
        }
        return next;
      },
      { replace: true },
    );

  const filters = {
    q: value('q'),
    status: value('status'),
    priority: value('priority'),
    assigneeId: value('assignee'),
  };
  const page = Math.max(1, Number.parseInt(value('page'), 10) || 1);
  const sort = Object.hasOwn(SORTS, value('sort')) ? value('sort') : 'dueDate';
  const due = Object.hasOwn(DUE, value('due')) ? value('due') : '';
  const q = useDebounced(filters.q.trim());
  const [status, priority, assigneeId] = [filters.status, filters.priority, filters.assigneeId];
  const [teamId, projectId, open] = [value('team'), value('project'), value('open')];

  const search = useMemo(
    () => ({
      q: q || undefined,
      status: status || undefined,
      priority: priority || undefined,
      assigneeId: assigneeId || undefined,
      teamId: teamId || undefined,
      projectId: projectId || undefined,
      open: open ? true : undefined,
      ...(due && DUE[due].query(localToday())),
      sort: SORTS[sort].sort,
      order: SORTS[sort].order,
    }),
    [q, status, priority, assigneeId, teamId, projectId, open, due, sort],
  );
  const load = useCallback(
    () => searchTasks({ ...search, page, pageSize: PAGE_SIZE }),
    [search, page],
  );
  const { loading, data, error, reload, refresh } = useAsync(load);
  const { data: options, refresh: refreshOptions } = useAsync(fetchSearchOptions);
  useWorkChanges(() => {
    refresh();
    refreshOptions();
  });

  const { teams, projects, people } = options ?? { teams: [], projects: [], people: [] };
  const inTeam = (item) => !teamId || item.teamIds.includes(teamId);

  return (
    <>
      <PageHeader
        title="Search tasks"
        description="Looks in titles, descriptions, comments and file names, in every project you can open."
      />
      <TaskFilters
        filters={filters}
        members={people.filter(inTeam).map((user) => ({ user }))}
        isFiltered={[...params.keys()].some((name) => name !== 'sort' && name !== 'page')}
        onClear={() => setParams(sort === 'dueDate' ? {} : { sort }, { replace: true })}
        onChange={(next) =>
          change({
            q: next.q,
            status: next.status,
            priority: next.priority,
            assignee: next.assigneeId,
          })
        }
      >
        <select
          aria-label="Filter by team"
          value={options ? teamId : ''}
          onChange={(event) => change({ team: event.target.value, project: '', assignee: '' })}
          className={selectClass}
        >
          <option value="">Any team</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by project"
          value={options ? projectId : ''}
          onChange={(event) => change({ project: event.target.value })}
          className={selectClass}
        >
          <option value="">Any project</option>
          {projects.filter(inTeam).map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by deadline"
          value={due}
          onChange={(event) => change({ due: event.target.value })}
          className={selectClass}
        >
          <option value="">Any deadline</option>
          {Object.entries(DUE).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort tasks"
          value={sort}
          onChange={(event) => change({ sort: event.target.value })}
          className={selectClass}
        >
          {Object.entries(SORTS).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <label className="flex h-10 items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            checked={Boolean(open)}
            onChange={(event) => change({ open: event.target.checked ? '1' : '' })}
            className="size-4 accent-brand"
          />
          Hide done
        </label>
        <ExportTasks
          name="Search results"
          getTasks={() => fetchAllPages(searchTasks, search)}
          disabled={!data?.total}
        />
      </TaskFilters>

      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <p role="status" className="mb-3 text-sm text-muted">
          {plural(data.total, 'task')} found
        </p>
      )}
      {data?.total === 0 && (
        <EmptyState
          icon={SearchX}
          title="No matching tasks"
          description="Try fewer filters or other words."
        />
      )}
      {data?.tasks.length > 0 && (
        <TaskList
          showProject
          showAssignee
          tasks={data.tasks}
          renderNote={(task) =>
            q && !textMatches(task, q) && 'Found in a comment or the name of a file'
          }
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
          onChange={(next) => change({ page: String(next) })}
        />
      )}
    </>
  );
}
