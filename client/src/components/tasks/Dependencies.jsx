import { X } from 'lucide-react';
import { useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../../api/client.js';
import { addDependency, removeDependency } from '../../api/tasks.js';
import { TASK_STATUSES } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import { StatusBadge } from '../ui/Badges.jsx';
import Button from '../ui/Button.jsx';

function LinkedTasks({ tasks, onOpen, onRemove, busy }) {
  return (
    <ul>
      {tasks.map((task) => (
        <li key={task.id} className="flex min-h-10 items-center gap-3 text-sm">
          <button
            type="button"
            onClick={() => onOpen(task.id)}
            className="min-w-0 flex-1 text-left break-words hover:underline"
          >
            {task.title}
          </button>
          <StatusBadge status={TASK_STATUSES[task.status]} />
          {onRemove && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRemove(task.id)}
              aria-label={`Stop waiting for ${task.title}`}
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** `tasks` are the project's tasks, to choose from. */
export default function Dependencies({ task, tasks, onChange, onOpen }) {
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { dependsOn, neededBy, permissions } = task;
  const linked = new Set([task.id, ...dependsOn.map((other) => other.id)]);
  const choices = tasks.filter((other) => !linked.has(other.id) && other.status !== 'DONE');
  // The chosen task may have been finished or deleted by someone else meanwhile.
  const selected = choices.some((other) => other.id === choice) ? choice : '';

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setChoice('');
      onChange();
    } catch (failure) {
      setError(getFieldErrors(failure).dependsOnId ?? getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const add = (event) => {
    event.preventDefault();
    run(() => addDependency(task.id, selected));
  };

  return (
    <section aria-labelledby="dependencies-heading">
      <h3 id="dependencies-heading" className="text-sm font-semibold">
        Depends on
      </h3>
      <p className="mb-1 text-sm text-muted">
        {dependsOn.length > 0
          ? 'This task can start once these are done.'
          : 'Nothing. This task can start at any time.'}
      </p>
      <LinkedTasks
        tasks={dependsOn}
        busy={busy}
        onOpen={onOpen}
        onRemove={permissions.canManage && ((other) => run(() => removeDependency(task.id, other)))}
      />
      {permissions.canManage && choices.length > 0 && (
        <form onSubmit={add} className="mt-1 flex gap-2">
          <select
            aria-label="Task that must be done first"
            value={selected}
            onChange={(event) => setChoice(event.target.value)}
            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm"
          >
            <option value="">Choose a task that must be done first</option>
            {choices.map((other) => (
              <option key={other.id} value={other.id}>
                {other.title}
              </option>
            ))}
          </select>
          <Button type="submit" variant="secondary" disabled={busy || !selected}>
            Add
          </Button>
        </form>
      )}
      <Alert className="mt-3">{error}</Alert>
      {neededBy.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Needed by</h3>
          <LinkedTasks tasks={neededBy} onOpen={onOpen} />
        </>
      )}
    </section>
  );
}
