import { createTask } from '../../api/tasks.js';
import { useForm } from '../../hooks/useForm.js';
import { toPayload } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import TaskFields from './TaskFields.jsx';

export default function NewTaskDialog({ projectId, teamId, members, status, onCreated, onClose }) {
  const form = useForm(
    {
      title: '',
      description: '',
      status,
      priority: 'MEDIUM',
      assigneeId: '',
      startDate: '',
      dueDate: '',
      estimatedHours: '',
    },
    async (values) => {
      await createTask(projectId, toPayload(values));
      onCreated();
      onClose();
    },
  );
  return (
    <Modal title="New task" wide onClose={onClose}>
      <form onSubmit={form.handleSubmit} noValidate className="mt-4 space-y-4">
        <TaskFields form={form} members={members} teamId={teamId} />
        <Alert>{form.formError}</Alert>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={form.busy}>
            Create task
          </Button>
        </div>
      </form>
    </Modal>
  );
}
