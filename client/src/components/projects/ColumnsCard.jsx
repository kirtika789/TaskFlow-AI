import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../../api/client.js';
import { saveColumns } from '../../api/projects.js';
import { boardColumns, TASK_STATUSES } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';

const MAX_COLUMNS = 12;
const iconButton =
  'grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent';

/** Standard columns have no id on the server yet; `key` identifies rows while editing. */
const toDraft = (project) =>
  boardColumns(project).map(({ id, name, status }) => ({
    key: id,
    id: project.columns.length > 0 ? id : undefined,
    name,
    status,
  }));

function Editor({ project, onChange }) {
  const [draft, setDraft] = useState(() => toDraft(project));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [resetting, setResetting] = useState(false);

  const rename = (key, name) =>
    setDraft(draft.map((column) => (column.key === key ? { ...column, name } : column)));
  const add = (status) =>
    setDraft([...draft, { key: crypto.randomUUID(), name: '', status, isNew: true }]);
  const remove = (key) => setDraft(draft.filter((column) => column.key !== key));
  const swap = (a, b) =>
    setDraft(draft.map((column) => (column === a ? b : column === b ? a : column)));

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveColumns(
        project.id,
        draft.map(({ id, name, status }) => ({ id, name, status })),
      );
      onChange();
    } catch (failure) {
      setError(Object.values(getFieldErrors(failure))[0] ?? getErrorMessage(failure));
      setBusy(false);
    }
  };
  const changed = JSON.stringify(draft) !== JSON.stringify(toDraft(project));

  return (
    <form onSubmit={save} noValidate className="space-y-5 p-5">
      <div>
        <h2 className="font-semibold">Board columns</h2>
        <p className="mt-1 text-sm text-muted">
          Rename columns or split a status into several steps. Progress, analytics and reminders
          still use the five statuses. Tasks in a removed column move to the first column of the
          same status.
        </p>
      </div>
      {Object.entries(TASK_STATUSES).map(([status, { label, dot }]) => {
        const columns = draft.filter((column) => column.status === status);
        return (
          <fieldset key={status}>
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
              {label}
            </legend>
            <ul className="space-y-2">
              {columns.map((column, i) => (
                <li key={column.key} className="flex items-center gap-1">
                  <input
                    autoFocus={column.isNew}
                    aria-label={`Column ${i + 1} for ${label}`}
                    value={column.name}
                    maxLength={40}
                    placeholder="Column name"
                    onChange={(event) => rename(column.key, event.target.value)}
                    className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm placeholder:text-muted"
                  />
                  {columns.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => swap(column, columns[i - 1])}
                        aria-label={`Move ${column.name || 'column'} earlier`}
                        className={iconButton}
                      >
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={i === columns.length - 1}
                        onClick={() => swap(column, columns[i + 1])}
                        aria-label={`Move ${column.name || 'column'} later`}
                        className={iconButton}
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(column.key)}
                        aria-label={`Remove ${column.name || 'column'}`}
                        className={iconButton}
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {draft.length < MAX_COLUMNS && (
              <Button variant="ghost" onClick={() => add(status)} className="mt-1">
                <Plus className="size-4" aria-hidden="true" />
                Add column<span className="sr-only"> to {label}</span>
              </Button>
            )}
          </fieldset>
        );
      })}
      <Alert>{error}</Alert>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={busy} disabled={!changed}>
          Save columns
        </Button>
        {project.columns.length > 0 && (
          <Button variant="ghost" onClick={() => setResetting(true)}>
            Use standard columns
          </Button>
        )}
      </div>
      {resetting && (
        <ConfirmDialog
          title="Use the standard columns?"
          description="Your own columns are removed. Tasks stay and keep their status."
          confirmLabel="Use standard columns"
          onConfirm={async () => {
            await saveColumns(project.id, []);
            onChange();
          }}
          onClose={() => setResetting(false)}
        />
      )}
    </form>
  );
}

export default function ColumnsCard({ project, onChange }) {
  return (
    <Card className="mt-6 max-w-2xl">
      {/* Starts again from the saved columns whenever anyone changes them. */}
      <Editor key={JSON.stringify(project.columns)} project={project} onChange={onChange} />
    </Card>
  );
}
