import { UserMinus } from 'lucide-react';
import { useState } from 'react';
import { changeRole, removeMember } from '../../api/teams.js';
import { getErrorMessage } from '../../api/client.js';
import { formatDate } from '../../lib/format.js';
import { canManageMembers, outranks, ROLE_HELP, ROLE_LABELS, rolesBelow } from '../../lib/roles.js';
import Alert from '../ui/Alert.jsx';
import Avatar from '../ui/Avatar.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import RoleBadge from '../ui/RoleBadge.jsx';

export default function MembersCard({ team, members, currentUserId, onChange }) {
  const [removing, setRemoving] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState(null);

  const updateRole = async (userId, role) => {
    setSavingId(userId);
    setError(null);
    try {
      await changeRole(team.id, userId, role);
      onChange();
    } catch (failure) {
      setError(getErrorMessage(failure));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Card aria-labelledby="members-heading">
      <h2 id="members-heading" className="px-5 pt-5 pb-3 font-semibold">
        Members <span className="font-normal text-muted">({members.length})</span>
      </h2>
      <Alert className="mx-5 mb-3">{error}</Alert>
      <ul className="divide-y divide-line border-t border-line">
        {members.map(({ user, role, joinedAt }) => {
          const editable = canManageMembers(team.role) && outranks(team.role, role);
          return (
            <li key={user.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <Avatar user={user} />
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate text-sm font-medium">
                  {user.name}
                  {user.id === currentUserId && <span className="text-muted"> (you)</span>}
                </p>
                <p className="truncate text-sm text-muted">{user.email}</p>
              </div>
              <span className="hidden text-sm text-muted md:block">
                Joined {formatDate(joinedAt)}
              </span>
              {editable ? (
                <>
                  <select
                    aria-label={`Role for ${user.name}`}
                    value={role}
                    disabled={savingId === user.id}
                    onChange={(event) => updateRole(user.id, event.target.value)}
                    className="h-10 rounded-lg border border-line bg-surface px-2 text-sm"
                  >
                    {rolesBelow(team.role).map((option) => (
                      <option key={option} value={option}>
                        {ROLE_LABELS[option]}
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
                <RoleBadge role={role} />
              )}
            </li>
          );
        })}
      </ul>
      <dl className="space-y-1.5 border-t border-line px-5 py-4 text-sm">
        {Object.entries(ROLE_HELP).map(([role, help]) => (
          <div key={role} className="sm:flex sm:gap-3">
            <dt className="shrink-0 font-medium sm:w-20">{ROLE_LABELS[role]}</dt>
            <dd className="text-muted">{help}</dd>
          </div>
        ))}
      </dl>
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}?`}
          description="They lose access to this team and its projects. Their tasks stay but become unassigned."
          confirmLabel="Remove member"
          onConfirm={async () => {
            await removeMember(team.id, removing.id);
            onChange();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </Card>
  );
}
