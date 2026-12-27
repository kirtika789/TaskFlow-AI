import { useCallback } from 'react';
import { fetchMembers } from '../../api/teams.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useTeamChanges } from '../../hooks/useLive.js';
import Field from '../ui/Field.jsx';

const toOption = ({ user }) => (
  <option key={user.id} value={user.id}>
    {user.name}
  </option>
);

/** Offers the whole team. The server adds the chosen person to the project if needed. */
export default function AssigneeField({ field, members, teamId, disabled }) {
  const load = useCallback(
    () => (disabled ? Promise.resolve([]) : fetchMembers(teamId)),
    [disabled, teamId],
  );
  const { data: team, error, refresh } = useAsync(load);
  useTeamChanges(refresh, teamId);

  const joined = new Set(members.map(({ user }) => user.id));
  const others = (team ?? []).filter(({ user }) => !joined.has(user.id));
  const newcomer = others.find(({ user }) => user.id === field.value)?.user;
  const hint =
    (error && 'Could not load the rest of the team.') ||
    (newcomer && `Saving also adds ${newcomer.name} to this project.`);

  return (
    <Field as="select" label="Assignee" disabled={disabled} hint={hint || undefined} {...field}>
      <option value="">Unassigned</option>
      {others.length === 0 ? (
        members.map(toOption)
      ) : (
        <>
          <optgroup label="In this project">{members.map(toOption)}</optgroup>
          <optgroup label="Others in the team">{others.map(toOption)}</optgroup>
        </>
      )}
    </Field>
  );
}
