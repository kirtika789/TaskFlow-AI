import { ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { fetchCalendar } from '../api/insights.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import Modal from '../components/ui/Modal.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useLiveEvent } from '../hooks/useLive.js';
import { isMonth, localToday, monthDays, shiftMonth } from '../lib/calendar.js';
import { formatLongDay, formatMonth } from '../lib/format.js';
import { isOverdue, TASK_STATUSES } from '../lib/work.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_PER_DAY = 3;

function groupByDay({ tasks, projects }) {
  const days = new Map();
  const add = (item) => days.set(item.dueDate, [...(days.get(item.dueDate) ?? []), item]);
  for (const project of projects) {
    add({ ...project, isProject: true, to: `/projects/${project.id}` });
  }
  for (const task of tasks) add({ ...task, to: `/projects/${task.project.id}?task=${task.id}` });
  return days;
}

/** `detailed` adds the project and status, where there is room for them. */
function Entry({ item, detailed = false }) {
  const finished = item.status === 'DONE' || item.status === 'COMPLETED';
  const name = item.isProject ? item.name : item.title;
  const tone = isOverdue(item) ? 'text-danger' : finished ? 'text-muted line-through' : '';
  return (
    <Link
      to={item.to}
      title={name}
      className={`flex items-center gap-1.5 rounded-md hover:bg-brand-soft ${
        detailed ? 'px-3 py-2.5 text-sm' : 'px-1.5 py-1 text-xs'
      }`}
    >
      {item.isProject ? (
        <Flag className="size-3 shrink-0 text-brand" aria-hidden="true" />
      ) : (
        <span
          className={`size-2 shrink-0 rounded-full ${TASK_STATUSES[item.status].dot}`}
          aria-hidden="true"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className={`block ${detailed ? 'break-words' : 'truncate'} ${tone}`}>{name}</span>
        {detailed && (
          <span className="block text-xs text-muted">
            {item.isProject
              ? 'Project deadline'
              : `${item.project.name} · ${TASK_STATUSES[item.status].label}`}
            {isOverdue(item) && ' · Overdue'}
          </span>
        )}
      </span>
      {!detailed && item.isProject && <span className="sr-only">(project deadline)</span>}
      {!detailed && isOverdue(item) && <span className="sr-only">(overdue)</span>}
    </Link>
  );
}

function MonthGrid({ month, days, items, today, onShowDay }) {
  return (
    <Card className="hidden overflow-hidden md:block">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Work due in {formatMonth(month)}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th
                key={name}
                scope="col"
                className="border-b border-line py-2 text-xs font-medium text-muted"
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, week) => (
            <tr key={days[week * 7]}>
              {days.slice(week * 7, week * 7 + 7).map((day) => {
                const entries = items.get(day) ?? [];
                const visible = entries.length > MAX_PER_DAY ? MAX_PER_DAY - 1 : MAX_PER_DAY;
                return (
                  <td
                    key={day}
                    data-day={day}
                    aria-current={day === today ? 'date' : undefined}
                    className={`h-32 border-b border-line p-1.5 align-top not-last:border-r ${
                      day.startsWith(month) ? '' : 'bg-canvas'
                    }`}
                  >
                    <time
                      dateTime={day}
                      className={`mb-1 grid size-6 place-items-center rounded-full text-xs tabular-nums ${
                        day === today
                          ? 'bg-brand font-semibold text-on-brand'
                          : day.startsWith(month)
                            ? 'text-ink'
                            : 'text-muted'
                      }`}
                    >
                      {Number(day.slice(8))}
                    </time>
                    {entries.slice(0, visible).map((item) => (
                      <Entry key={item.id} item={item} />
                    ))}
                    {entries.length > visible && (
                      <button
                        type="button"
                        onClick={() => onShowDay(day)}
                        aria-label={`Show all ${entries.length} due on ${formatLongDay(day)}`}
                        className="w-full rounded-md px-1.5 py-1 text-left text-xs font-medium text-brand hover:bg-brand-soft"
                      >
                        {entries.length - visible} more
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Phones get a list of the days that have something due. */
function MonthList({ month, days, items, today }) {
  const busy = days.filter((day) => day.startsWith(month) && items.has(day));
  return (
    <div className="space-y-4 md:hidden">
      {busy.length === 0 && (
        <Card className="px-6 py-12 text-center text-sm text-muted">
          Nothing is due in {formatMonth(month)}.
        </Card>
      )}
      {busy.map((day) => (
        <section key={day}>
          <h2 className="mb-1.5 text-sm font-semibold">
            {formatLongDay(day)}
            {day === today && <span className="ml-2 font-medium text-brand">Today</span>}
          </h2>
          <Card as="div" className="p-1.5">
            {items.get(day).map((item) => (
              <Entry key={item.id} item={item} detailed />
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}

function MonthView({ month, mine, today }) {
  const [openDay, setOpenDay] = useState(null);
  const days = monthDays(month);
  const load = useCallback(async () => {
    const shown = monthDays(month);
    const range = { from: shown[0], to: shown.at(-1), mine: mine || undefined };
    return { month, ...(await fetchCalendar(range)) };
  }, [month, mine]);
  const { loading, data, error, reload, refresh } = useAsync(load);
  useLiveEvent('connect', refresh);
  useLiveEvent('notification:new', refresh);

  // While another month loads, its grid is shown empty instead of with the wrong month's work.
  const items = groupByDay(data?.month === month ? data : { tasks: [], projects: [] });

  return (
    <>
      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <>
          {data.truncated && (
            <Alert className="mb-4">
              Too much is due this month to show all of it. Try “Only my tasks”.
            </Alert>
          )}
          <MonthGrid month={month} days={days} items={items} today={today} onShowDay={setOpenDay} />
          <MonthList month={month} days={days} items={items} today={today} />
        </>
      )}
      {openDay && (
        <Modal title={formatLongDay(openDay)} onClose={() => setOpenDay(null)}>
          <div className="mt-3 max-h-[60dvh] overflow-y-auto">
            {(items.get(openDay) ?? []).map((item) => (
              <Entry key={item.id} item={item} detailed />
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

export default function Calendar() {
  const today = localToday();
  const [params, setParams] = useSearchParams();
  const month = isMonth(params.get('month')) ? params.get('month') : today.slice(0, 7);
  const mine = params.get('show') === 'mine';

  const update = (changes) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      return next;
    });

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Task and project deadlines in projects you can open."
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          aria-label="Previous month"
          onClick={() => update({ month: shiftMonth(month, -1) })}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          aria-label="Next month"
          onClick={() => update({ month: shiftMonth(month, 1) })}
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
        <p aria-live="polite" className="min-w-40 px-2 font-semibold">
          {formatMonth(month)}
        </p>
        {month !== today.slice(0, 7) && (
          <Button variant="ghost" onClick={() => update({ month: '' })}>
            Today
          </Button>
        )}
        <select
          aria-label="Tasks to show"
          value={mine ? 'mine' : ''}
          onChange={(event) => update({ show: event.target.value })}
          className="h-10 rounded-lg border border-line bg-surface px-3 text-sm sm:ml-auto"
        >
          <option value="">Everyone’s tasks</option>
          <option value="mine">Only my tasks</option>
        </select>
      </div>

      <MonthView month={month} mine={mine} today={today} />
    </>
  );
}
