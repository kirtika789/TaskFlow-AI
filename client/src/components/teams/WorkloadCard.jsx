import { useCallback } from 'react';
import { Link } from 'react-router';
import { fetchWorkload } from '../../api/teams.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useWorkChanges } from '../../hooks/useLive.js';
import { plural } from '../../lib/format.js';
import Avatar from '../ui/Avatar.jsx';
import Card from '../ui/Card.jsx';
import { LoadError, Loading } from '../ui/States.jsx';

/** A normal working week. More than this due within seven days cannot be finished in time. */
const WEEK_HOURS = 40;
const formatHours = (hours) => `${Math.round(hours * 10) / 10} h`;

function advice({ members, unassigned }) {
  const busiest = members[0];
  const freest = members.at(-1);
  if (busiest.hoursSoon > WEEK_HOURS && members.length > 1 && freest.hoursSoon < WEEK_HOURS) {
    const unsure =
      freest.unestimated > 0 &&
      `, but ${plural(freest.unestimated, 'task')} there ${freest.unestimated === 1 ? 'has' : 'have'} no estimate`;
    return `${busiest.user.name} has more than a week of work due. ${freest.user.name} has the fewest hours due${unsure || ''}.`;
  }
  if (unassigned.open > 0) return `${plural(unassigned.open, 'open task')} still need an owner.`;
  return null;
}

function Row({ name, avatar, counts, to }) {
  const { open, overdue, dueSoon, hoursSoon, unestimated } = counts;
  const heavy = hoursSoon > WEEK_HOURS;
  const details = [
    plural(open, 'open task'),
    dueSoon > 0 && `${dueSoon} due within 7 days`,
    unestimated > 0 && `${unestimated} without an estimate`,
  ].filter(Boolean);
  return (
    <li className="relative grid items-center gap-x-6 gap-y-2 px-5 py-3 hover:bg-canvas sm:grid-cols-[1fr_14rem]">
      <div className="flex min-w-0 items-center gap-3">
        {avatar}
        <div className="min-w-0">
          <Link
            to={to}
            className="text-sm font-medium break-words after:absolute after:inset-0"
            aria-label={`${name}: show open tasks`}
          >
            {name}
          </Link>
          <p className="text-xs text-muted">
            {details.join(' · ')}
            {overdue > 0 && <span className="text-danger"> · {overdue} overdue</span>}
          </p>
        </div>
      </div>
      <div>
        <p className="mb-1.5 flex justify-between text-xs text-muted">
          <span>
            {heavy ? <span className="text-danger">Overloaded</span> : 'Due within 7 days'}
          </span>
          <span className="font-medium text-ink tabular-nums">{formatHours(hoursSoon)}</span>
        </p>
        <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div
            className={`h-full rounded-full ${heavy ? 'bg-danger' : 'bg-brand'}`}
            style={{ width: `${Math.min(100, (hoursSoon / WEEK_HOURS) * 100)}%` }}
          />
        </div>
      </div>
    </li>
  );
}

export default function WorkloadCard({ teamId }) {
  const load = useCallback(() => fetchWorkload(teamId), [teamId]);
  const { loading, data, error, reload, refresh } = useAsync(load);
  useWorkChanges(refresh);
  const tasksOf = (assignee) => `/search?team=${teamId}&assignee=${assignee}&open=1`;
  const hint = data && advice(data);

  return (
    <Card aria-labelledby="workload-heading">
      <div className="px-5 pt-5 pb-3">
        <h2 id="workload-heading" className="font-semibold">
          Workload
        </h2>
        <p className="text-sm text-muted">
          Estimated hours that are overdue or due within 7 days, against a {WEEK_HOURS}-hour week.
          Counts projects you can open.
        </p>
        {hint && <p className="mt-2 text-sm">{hint}</p>}
      </div>
      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <ul className="divide-y divide-line border-t border-line">
          {data.members.map(({ user, ...counts }) => (
            <Row
              key={user.id}
              name={user.name}
              avatar={<Avatar user={user} />}
              counts={counts}
              to={tasksOf(user.id)}
            />
          ))}
          {data.unassigned.open > 0 && (
            <Row name="Unassigned" counts={data.unassigned} to={tasksOf('unassigned')} />
          )}
        </ul>
      )}
    </Card>
  );
}
