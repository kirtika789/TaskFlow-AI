import { useState } from 'react';
import { useNavigate } from 'react-router';
import { deleteProject, updateProject } from '../../api/projects.js';
import { useStoredForm } from '../../hooks/useStoredForm.js';
import { toPayload } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import ProjectFields from './ProjectFields.jsx';

export default function ProjectSettings({ project, onChange }) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const form = useStoredForm(
    {
      name: project.name,
      description: project.description ?? '',
      status: project.status,
      priority: project.priority,
      startDate: project.startDate ?? '',
      dueDate: project.dueDate ?? '',
    },
    async (changes) => {
      setSaved(false);
      await updateProject(project.id, toPayload(changes));
      setSaved(true);
      onChange();
    },
  );

  return (
    <Card className="max-w-2xl divide-y divide-line">
      <form onSubmit={form.handleSubmit} noValidate className="space-y-4 p-5">
        <ProjectFields form={form} />
        <Alert>{form.formError}</Alert>
        {saved && <Alert tone="success">Project saved.</Alert>}
        <Button type="submit" busy={form.busy}>
          Save changes
        </Button>
      </form>
      {project.permissions.canDelete && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-medium">Delete project</h2>
            <p className="text-sm text-muted">Also deletes its tasks and comments, permanently.</p>
          </div>
          <Button variant="danger" onClick={() => setDeleting(true)}>
            Delete project
          </Button>
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${project.name}?`}
          description="This permanently deletes the project with all of its tasks and comments. It cannot be undone."
          confirmLabel="Delete project"
          requiredText={project.name}
          onConfirm={async () => {
            await deleteProject(project.id);
            navigate('/projects');
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </Card>
  );
}
