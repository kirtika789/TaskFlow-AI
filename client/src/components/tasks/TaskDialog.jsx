import { useCallback, useState } from 'react';
import { deleteTask, fetchTask, updateTask } from '../../api/tasks.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useForm } from '../../hooks/useForm.js';
import { formatTime } from '../../lib/format.js';
import { toPayload } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Modal from '../ui/Modal.jsx';
import { LoadError, Loading } from '../ui/States.jsx';
import Comments from './Comments.jsx';
import Subtasks from './Subtasks.jsx';
import TaskFields from './TaskFields.jsx';

const toFormValues = (task) => ({
  title: task.title,
  description: task.description ?? '',
  status: task.status,
  priority: task.priority,
  assigneeId: task.assigneeId ?? '',
  startDate: task.startDate ?? '',
  dueDate: task.dueDate ?? '',
  estimatedHours: task.estimatedHours?.toString() ?? '',
});

function TaskForm({ task, members, onChange, onDelete }) {
  const { canManage, canContribute } = task.permissions;
  const [saved, setSaved] = useState(false);
  const stored = toFormValues(task);

  const form = useForm(stored, async (values) => {
    setSaved(false);
    // Sending only what changed avoids undoing someone else's edit to another field.
    const changes = Object.fromEntries(
      Object.entries(values).filter(([name, value]) => value !== stored[name]),
    );
    if (Object.keys(changes).length > 0) {
      await updateTask(task.id, toPayload(changes));
      onChange();
    }
    setSaved(true);
  });

  return (
    <form onSubmit={form.handleSubmit} noValidate className="space-y-4">
      <TaskFields
        form={form}
        members={members}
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

export default function TaskDialog({ taskId, members, onChange, onClose }) {
  const load = useCallback(() => fetchTask(taskId), [taskId]);
  const { loading, data: task, error, reload } = useAsync(load);
  const [deleting, setDeleting] = useState(false);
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
              members={members}
              onChange={changed}
              onDelete={() => setDeleting(true)}
            />
            <Subtasks task={task} onChange={changed} />
            <Comments task={task} onChange={onChange} />
            <p className="border-t border-line pt-4 text-xs text-muted">
              Created {formatTime(task.createdAt)} · Updated {formatTime(task.updatedAt)}
            </p>
          </>
        )}
      </div>
      {deleting && (
        <ConfirmDialog
          title="Delete this task?"
          description="Its subtasks and comments are deleted too. This cannot be undone."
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
