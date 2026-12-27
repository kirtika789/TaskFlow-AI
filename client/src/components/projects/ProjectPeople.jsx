import { UserMinus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import { addProjectMember, changeProjectRole, removeProjectMember } from '../../api/projects.js';
import { fetchMembers } from '../../api/teams.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useTeamChanges } from '../../hooks/useLive.js';
import Alert from '../ui/Alert.jsx';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Field from '../ui/Field.jsx';
import { LoadError, Loading } from '../ui/States.jsx';

const ROLES = { LEAD: 'Lead', CONTRIBUTOR: 'Contributor' };

function AddPerson({ project, members, onChange }) {
  const load = useCallback(() => fetchMembers(project.team.id), [project.team.id]);
  const { loading, data, error, reload, refresh } = useAsync(load);
  useTeamChanges(refresh, project.team.id);
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  if (loading) return <Loading className="py-3" />;
  if (error) return <LoadError message={error} onRetry={reload} />;

  const joined = new Set(members.map((member) => member.user.id));
  const candidates = data.filter((member) => !joined.has(member.user.id));
  if (candidates.length === 0) {
    return (
      <p className="text-sm text-muted">
        Everyone in {project.team.name} is already in this project.
      </p>
    );
  }

  const add = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      await addProjectMember(project.id, { userId });
      setUserId('');
      onChange();
    } catch (problem) {
      setFailure(getErrorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={add} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field
          as="select"
          label={`Add someone from ${project.team.name}`}
          className="min-w-48 flex-1"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
        >
          <option value="">Choose a person</option>
          {candidates.map(({ user }) => (
            <option key={user.id} value={user.id}>
              {user.name} ({user.email})
            </option>
          ))}
        </Field>
        <Button type="submit" busy={busy} disabled={!userId}>
          Add
        </Button>
      </div>
      <Alert>{failure}</Alert>
    </form>
  );
}

export default function ProjectPeople({ project, members, onChange }) {
  const [removing, setRemoving] = useState(null);
  const [error, setError] = useState(null);
  const { canManage } = project.permissions;

  const updateRole = (userId, role) => {
    setError(null);
    changeProjectRole(project.id, userId, role).then(onChange, (failure) =>
      setError(getErrorMessage(failure)),
    );
  };

  return (
    <Card className="max-w-2xl divide-y divide-line">
      <div className="space-y-4 p-5">
        <p className="text-sm text-muted">
          Joining the team does not add someone here. Add them below, or assign them a task. Leads
          can manage the whole project; contributors update the tasks assigned to them. The team’s
          owner, admins and managers can open every project, even if they are not listed here.
        </p>
        {canManage && <AddPerson project={project} members={members} onChange={onChange} />}
        <Alert>{error}</Alert>
      </div>
      <ul className="divide-y divide-line">
        {members.map(({ user, role }) => (
          <li key={user.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <Avatar user={user} />
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-sm text-muted">{user.email}</p>
            </div>
            {canManage ? (
              <>
                <select
                  aria-label={`Project role for ${user.name}`}
                  value={role}
                  onChange={(event) => updateRole(user.id, event.target.value)}
                  className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
                >
                  {Object.entries(ROLES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setRemoving(user)}
                  aria-label={`Remove ${user.name}`}
                  className="grid size-10 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
                >
                  <UserMinus className="size-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <span className="text-sm text-muted">{ROLES[role]}</span>
            )}
          </li>
        ))}
      </ul>
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name} from this project?`}
          description="Tasks assigned to them stay on the board but become unassigned."
          confirmLabel="Remove"
          onConfirm={async () => {
            await removeProjectMember(project.id, removing.id);
            onChange();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </Card>
  );
}
