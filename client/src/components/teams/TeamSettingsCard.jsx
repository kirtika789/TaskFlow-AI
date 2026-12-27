import { useState } from 'react';
import { useNavigate } from 'react-router';
import { deleteTeam, removeMember, transferTeam, updateTeam } from '../../api/teams.js';
import { useStoredForm } from '../../hooks/useStoredForm.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Field from '../ui/Field.jsx';

export function LeaveTeamButton({ team, userId }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Leave team
      </Button>
      {open && (
        <ConfirmDialog
          title={`Leave ${team.name}?`}
          description="You lose access to its projects, and tasks assigned to you become unassigned. You need a new invitation to return."
          confirmLabel="Leave team"
          onConfirm={async () => {
            await removeMember(team.id, userId);
            navigate('/teams');
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export default function TeamSettingsCard({ team, members, onChange }) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const [saved, setSaved] = useState(false);
  const others = members.filter((member) => member.role !== 'OWNER');
  const [newOwnerId, setNewOwnerId] = useState('');
  const newOwner = others.find((member) => member.user.id === newOwnerId)?.user;

  const form = useStoredForm(
    { name: team.name, description: team.description ?? '' },
    async (changes) => {
      setSaved(false);
      await updateTeam(team.id, changes);
      setSaved(true);
      onChange();
    },
  );

  return (
    <Card aria-labelledby="settings-heading" className="divide-y divide-line">
      <form onSubmit={form.handleSubmit} noValidate className="space-y-4 p-5">
        <h2 id="settings-heading" className="font-semibold">
          Team settings
        </h2>
        <Field label="Team name" {...form.field('name')} />
        <Field as="textarea" label="Description (optional)" {...form.field('description')} />
        <Alert>{form.formError}</Alert>
        {saved && <Alert tone="success">Team saved.</Alert>}
        <Button type="submit" busy={form.busy}>
          Save changes
        </Button>
      </form>

      {others.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 p-5">
          <Field
            as="select"
            label="Transfer ownership"
            className="min-w-48 flex-1"
            value={newOwner ? newOwnerId : ''}
            onChange={(event) => setNewOwnerId(event.target.value)}
          >
            <option value="">Choose a member</option>
            {others.map(({ user }) => (
              <option key={user.id} value={user.id}>
                {user.name} ({user.email})
              </option>
            ))}
          </Field>
          <Button variant="secondary" disabled={!newOwner} onClick={() => setDialog('transfer')}>
            Transfer
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h3 className="text-sm font-medium">Delete team</h3>
          <p className="text-sm text-muted">Also deletes its projects and tasks, permanently.</p>
        </div>
        <Button variant="danger" onClick={() => setDialog('delete')}>
          Delete team
        </Button>
      </div>

      {dialog === 'transfer' && newOwner && (
        <ConfirmDialog
          title={`Make ${newOwner.name} the owner?`}
          description="They take full control of the team and you become an admin. Only they can reverse this."
          confirmLabel="Transfer ownership"
          tone="primary"
          onConfirm={async () => {
            await transferTeam(team.id, newOwner.id);
            onChange();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title={`Delete ${team.name}?`}
          description="This permanently deletes the team with all of its projects, tasks and comments. It cannot be undone."
          confirmLabel="Delete team"
          requiredText={team.name}
          onConfirm={async () => {
            await deleteTeam(team.id);
            navigate('/teams');
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </Card>
  );
}
