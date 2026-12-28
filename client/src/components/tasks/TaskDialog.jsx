import { useCallback, useState } from 'react';
import { deleteTask, fetchTask, updateTask } from '../../api/tasks.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useLiveEvent } from '../../hooks/useLive.js';
import { useStoredForm } from '../../hooks/useStoredForm.js';
import { formatTime } from '../../lib/format.js';
import { columnInput, columnOf, toPayload } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Modal from '../ui/Modal.jsx';
import { LoadError, Loading } from '../ui/States.jsx';
import Attachments from './Attachments.jsx';
import Comments from './Comments.jsx';
import Dependencies from './Dependencies.jsx';
import Subtasks from './Subtasks.jsx';
import TaskFields from './TaskFields.jsx';

const toFormValues = (task, columns) => ({
  title: task.title,
  description: task.description ?? '',
  status: columnOf(columns, task),
  priority: task.priority,
  assigneeId: task.assigneeId ?? '',
  startDate: task.startDate ?? '',
  dueDate: task.dueDate ?? '',
  estimatedHours: task.estimatedHours?.toString() ?? '',
});

function TaskForm({ task, columns, teamId, members, onChange, onDelete }) {
  const { canManage, canContribute } = task.permissions;
  const [saved, setSaved] = useState(false);
  const form = useStoredForm(toFormValues(task, columns), async (changes) => {
    setSaved(false);
    await updateTask(task.id, {
      ...toPayload(changes),
      ...(changes.status && columnInput(columns, changes.status)),
    });
    onChange();
    setSaved(true);
  });

  return (
    <form onSubmit={form.handleSubmit} noValidate className="space-y-4">
      <TaskFields
        form={form}
        columns={columns}
        members={members}
        teamId={teamId}
        canManage={canManage}
        canContribute={canContribute}
      />
      <Alert>{form.formError}</Alert>
      {saved && <Alert tone="success">Task saved.</Alert>}
      {canContribute ? (
        <div className="flex flex-wrap justify-between gap-3">
          <Button type="submit" busy={form.busy}>
            Save task
          </Button>
          {canManage && (
            <Button variant="ghost" onClick={onDelete}>
              Delete task
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted">
          Only the assignee and project managers can change this task.
        </p>
      )}
    </form>
  );
}

export default function TaskDialog({
  taskId,
  teamId,
  columns,
  members,
  tasks,
  onChange,
  onOpen,
  onClose,
}) {
  const load = useCallback(() => fetchTask(taskId), [taskId]);
  const { loading, data: task, error, reload, refresh } = useAsync(load);
  const [deleting, setDeleting] = useState(false);
  useLiveEvent('connect', refresh);
  const linked = task ? [...task.dependsOn, ...task.neededBy] : [];
  const shown = new Set([taskId, ...linked.map((other) => other.id)]);
  // Changes to people and dependencies have no task id, but may concern this one.
  useLiveEvent(
    'project:changed',
    (event) => (!event.taskId || shown.has(event.taskId)) && refresh(),
  );
  const changed = () => {
    reload();
    onChange();
  };

  return (
    <Modal title="Task details" wide onClose={onClose}>
      <div className="mt-4 space-y-6">
        {loading && <Loading />}
        {error && <LoadError message={error} onRetry={reload} />}
        {task && (
          <>
            <TaskForm
              task={task}
              columns={columns}
              members={members}
              teamId={teamId}
              onChange={changed}
              onDelete={() => setDeleting(true)}
            />
            <Subtasks task={task} onChange={changed} />
            <Dependencies task={task} tasks={tasks} onChange={changed} onOpen={onOpen} />
            <Attachments task={task} onChange={changed} />
            <Comments task={task} onChange={onChange} />
            <p className="border-t border-line pt-4 text-xs text-muted">
              Created {formatTime(task.createdAt)} · Updated {formatTime(task.updatedAt)}
              {task.completedAt &&
                ` · Completed ${formatTime(task.completedAt)}${task.completer ? ` by ${task.completer.name}` : ''}`}
            </p>
          </>
        )}
      </div>
      {deleting && (
        <ConfirmDialog
          title="Delete this task?"
          description="Its subtasks, files and comments are deleted too. This cannot be undone."
          confirmLabel="Delete task"
          onConfirm={async () => {
            await deleteTask(taskId);
            onChange();
            onClose();
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </Modal>
  );
}
