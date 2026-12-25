import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import { createSubtask, deleteSubtask, updateSubtask } from '../../api/tasks.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';

export default function Subtasks({ task, onChange }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { subtasks, permissions } = task;
  const done = subtasks.filter((subtask) => subtask.isCompleted).length;

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChange();
      return true;
    } catch (failure) {
      setError(getErrorMessage(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (event) => {
    event.preventDefault();
    if (await run(() => createSubtask(task.id, title))) setTitle('');
  };

  return (
    <section aria-labelledby="subtasks-heading">
      <h3 id="subtasks-heading" className="mb-2 text-sm font-semibold">
        Subtasks{' '}
        {subtasks.length > 0 && (
          <span className="font-normal text-muted">
            {done} of {subtasks.length} done
          </span>
        )}
      </h3>
      {subtasks.length === 0 && !permissions.canContribute && (
        <p className="text-sm text-muted">None.</p>
      )}
      <ul>
        {subtasks.map((subtask) => (
          <li key={subtask.id} className="flex items-center gap-2">
            <label className="flex min-h-10 min-w-0 flex-1 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={subtask.isCompleted}
                disabled={busy || !permissions.canContribute}
                onChange={(event) =>
                  run(() =>
                    updateSubtask(task.id, subtask.id, { isCompleted: event.target.checked }),
                  )
                }
                className="size-4 shrink-0 accent-brand"
              />
              <span
                className={`min-w-0 break-words ${subtask.isCompleted ? 'text-muted line-through' : ''}`}
              >
                {subtask.title}
              </span>
            </label>
            {permissions.canContribute && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => deleteSubtask(task.id, subtask.id))}
                aria-label={`Delete subtask ${subtask.title}`}
                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {permissions.canContribute && (
        <form onSubmit={add} className="mt-1 flex gap-2">
          <input
            aria-label="New subtask"
            placeholder="Add a subtask"
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm placeholder:text-muted"
          />
          <Button type="submit" variant="secondary" disabled={busy || !title.trim()}>
            Add
          </Button>
        </form>
      )}
      <Alert className="mt-3">{error}</Alert>
    </section>
  );
}
