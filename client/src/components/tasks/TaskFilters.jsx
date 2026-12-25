import { Search } from 'lucide-react';
import { NO_FILTERS, PRIORITIES, TASK_STATUSES } from '../../lib/work.js';
import Button from '../ui/Button.jsx';
import OptionList from '../ui/OptionList.jsx';

const selectClass = 'h-10 rounded-lg border border-line bg-surface px-3 text-sm';

/** Leave out `members` to hide the assignee filter. */
export default function TaskFilters({ filters, onChange, members, children }) {
  const update = (name) => (event) => onChange({ ...filters, [name]: event.target.value });
  const active = Object.keys(NO_FILTERS).some((name) => filters[name]);

  return (
    <div role="search" className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative min-w-52 flex-1 sm:max-w-xs">
        <Search
          className="pointer-events-none absolute top-3 left-3 size-4 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search tasks"
          placeholder="Search tasks"
          value={filters.q}
          onChange={update('q')}
          className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm placeholder:text-muted"
        />
      </div>
      <select
        aria-label="Filter by status"
        value={filters.status}
        onChange={update('status')}
        className={selectClass}
      >
        <option value="">Any status</option>
        <OptionList from={TASK_STATUSES} />
      </select>
      <select
        aria-label="Filter by priority"
        value={filters.priority}
        onChange={update('priority')}
        className={selectClass}
      >
        <option value="">Any priority</option>
        <OptionList from={PRIORITIES} />
      </select>
      {members && (
        <select
          aria-label="Filter by assignee"
          value={filters.assigneeId}
          onChange={update('assigneeId')}
          className={`${selectClass} max-w-48`}
        >
          <option value="">Anyone</option>
          <option value="unassigned">Unassigned</option>
          {members.map(({ user }) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      )}
      {children}
      {active && (
        <Button variant="ghost" onClick={() => onChange({ ...filters, ...NO_FILTERS })}>
          Clear
        </Button>
      )}
    </div>
  );
}
