import { FolderKanban, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { createProject, fetchProjects } from '../api/projects.js';
import { fetchTeams } from '../api/teams.js';
import ProjectFields from '../components/projects/ProjectFields.jsx';
import Alert from '../components/ui/Alert.jsx';
import { DueDate, PriorityBadge, ProgressBar, StatusBadge } from '../components/ui/Badges.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import Field from '../components/ui/Field.jsx';
import Modal from '../components/ui/Modal.jsx';
import OptionList from '../components/ui/OptionList.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { EmptyState, LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useForm } from '../hooks/useForm.js';
import { useLiveEvent, useTeamChanges } from '../hooks/useLive.js';
import { canCreateProjects } from '../lib/roles.js';
import { PROJECT_STATUSES, toPayload } from '../lib/work.js';

const load = () => Promise.all([fetchProjects(), fetchTeams()]);
const selectClass = 'h-10 rounded-lg border border-line bg-surface px-3 text-sm';

function CreateProjectDialog({ teams, onClose }) {
  const navigate = useNavigate();
  const form = useForm(
    {
      teamId: teams[0].id,
      name: '',
      description: '',
      status: 'PLANNING',
      priority: 'MEDIUM',
      startDate: '',
      dueDate: '',
    },
    async (values) => {
      const project = await createProject(toPayload(values));
      navigate(`/projects/${project.id}`);
    },
  );
  return (
    <Modal title="Create a project" onClose={onClose}>
      <form onSubmit={form.handleSubmit} noValidate className="mt-4 space-y-4">
        <Field as="select" label="Team" {...form.field('teamId')}>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </Field>
        <ProjectFields form={form} />
        <Alert>{form.formError}</Alert>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={form.busy}>
            Create project
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ProjectCard({ project }) {
  return (
    <Card as="li" className="relative flex flex-col p-5 transition-colors hover:border-brand/50">
      <div className="flex items-center justify-between gap-3">
        <StatusBadge status={PROJECT_STATUSES[project.status]} />
        <PriorityBadge priority={project.priority} />
      </div>
      <h2 className="mt-3 font-semibold break-words">
        <Link to={`/projects/${project.id}`} className="after:absolute after:inset-0">
          {project.name}
        </Link>
      </h2>
      <p className="mt-0.5 text-sm text-muted">{project.team.name}</p>
      <p className="mt-2 mb-4 line-clamp-2 text-sm text-muted">{project.description}</p>
      <div className="mt-auto space-y-3">
        <ProgressBar project={project} />
        <DueDate item={project} />
      </div>
    </Card>
  );
}

function ProjectGrid({ projects, teams }) {
  const [teamId, setTeamId] = useState('');
  const [status, setStatus] = useState('');
  const shown = projects.filter(
    (project) => (!teamId || project.team.id === teamId) && (!status || project.status === status),
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <select
          aria-label="Filter by team"
          value={teamId}
          onChange={(event) => setTeamId(event.target.value)}
          className={`${selectClass} max-w-full`}
        >
          <option value="">All teams</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className={selectClass}
        >
          <option value="">Any status</option>
          <OptionList from={PROJECT_STATUSES} />
        </select>
      </div>
      {shown.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">No projects match these filters.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </ul>
      )}
    </>
  );
}

export default function Projects() {
  const { loading, data, error, reload, refresh } = useAsync(load);
  useLiveEvent('notification:new', refresh);
  useTeamChanges(refresh);
  const [creating, setCreating] = useState(false);
  const [projects = [], teams = []] = data ?? [];
  const creatable = teams.filter((team) => canCreateProjects(team.role));

  let action = null;
  let hint = 'You will see projects here when someone adds you to one.';
  if (creatable.length > 0) {
    hint = 'Create one to start planning tasks with your team.';
    action = (
      <Button onClick={() => setCreating(true)}>
        <Plus className="size-4" aria-hidden="true" />
        Create project
      </Button>
    );
  } else if (teams.length === 0) {
    hint = 'Projects belong to a team, so create or join a team first.';
    action = (
      <Button as={Link} to="/teams">
        Go to teams
      </Button>
    );
  }

  return (
    <>
      <PageHeader
        title="My Projects"
        description="Every project you can open, across your teams."
        actions={projects.length > 0 && creatable.length > 0 && action}
      />
      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && projects.length === 0 && (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={hint}
          action={action}
        />
      )}
      {projects.length > 0 && <ProjectGrid projects={projects} teams={teams} />}
      {creating && <CreateProjectDialog teams={creatable} onClose={() => setCreating(false)} />}
    </>
  );
}
