import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { createTeam, fetchTeams } from '../api/teams.js';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import Field from '../components/ui/Field.jsx';
import Modal from '../components/ui/Modal.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import RoleBadge from '../components/ui/RoleBadge.jsx';
import { EmptyState, LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useForm } from '../hooks/useForm.js';
import { useTeamChanges } from '../hooks/useLive.js';
import { plural } from '../lib/format.js';

function CreateTeamDialog({ onClose }) {
  const navigate = useNavigate();
  const form = useForm({ name: '', description: '' }, async (values) => {
    const team = await createTeam(values);
    navigate(`/teams/${team.id}`);
  });
  return (
    <Modal title="Create a team" onClose={onClose}>
      <form onSubmit={form.handleSubmit} noValidate className="mt-4 space-y-4">
        <Field label="Team name" {...form.field('name')} />
        <Field as="textarea" label="Description (optional)" {...form.field('description')} />
        <Alert>{form.formError}</Alert>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={form.busy}>
            Create team
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Teams() {
  const { loading, data: teams, error, reload, refresh } = useAsync(fetchTeams);
  useTeamChanges(refresh);
  const [creating, setCreating] = useState(false);
  const createButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus className="size-4" aria-hidden="true" />
      Create team
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Teams"
        description="Projects belong to a team, and roles decide who can change what."
        actions={teams?.length > 0 && createButton}
      />
      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {teams?.length === 0 && (
        <EmptyState
          icon={Users}
          title="No teams yet"
          description="Create a team to invite people, or open an invitation link someone sent you."
          action={createButton}
        />
      )}
      {teams?.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {teams.map((team) => (
            <Card
              as="li"
              key={team.id}
              className="relative flex flex-col p-5 transition-colors hover:border-brand/50"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 font-semibold break-words">
                  <Link to={`/teams/${team.id}`} className="after:absolute after:inset-0">
                    {team.name}
                  </Link>
                </h2>
                <RoleBadge role={team.role} />
              </div>
              <p className="mt-1 mb-4 line-clamp-2 text-sm text-muted">
                {team.description ?? 'No description'}
              </p>
              <p className="mt-auto text-sm text-muted">
                {plural(team.memberCount, 'member')} · {plural(team.projectCount, 'project')}
              </p>
            </Card>
          ))}
        </ul>
      )}
      {creating && <CreateTeamDialog onClose={() => setCreating(false)} />}
    </>
  );
}
