import { Check, Copy, X } from 'lucide-react';
import { useCallback, useState } from 'react';
import { createInvitation, fetchInvitations, revokeInvitation } from '../../api/teams.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useForm } from '../../hooks/useForm.js';
import { useTeamChanges } from '../../hooks/useLive.js';
import { formatDate } from '../../lib/format.js';
import { outranks, ROLE_HELP, ROLE_LABELS, rolesBelow } from '../../lib/roles.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Field from '../ui/Field.jsx';
import { LoadError, Loading } from '../ui/States.jsx';

function InviteLink({ link }) {
  const [status, setStatus] = useState(null);
  const copy = () =>
    navigator.clipboard.writeText(link.url).then(
      () => setStatus('copied'),
      () => setStatus('failed'),
    );

  return (
    <div className="space-y-3 rounded-lg border border-brand/30 bg-brand-soft/50 p-4">
      <p className="text-sm">
        Send this link to <strong className="font-medium">{link.email}</strong>. It is shown only
        once, works for that email address, and expires on {formatDate(link.expiresAt)}.
      </p>
      <div className="flex gap-2">
        <input
          readOnly
          aria-label="Invitation link"
          value={link.url}
          onFocus={(event) => event.target.select()}
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm"
        />
        <Button onClick={copy}>
          {status === 'copied' ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          <span aria-live="polite">{status === 'copied' ? 'Copied' : 'Copy'}</span>
        </Button>
      </div>
      {status === 'failed' && (
        <p role="alert" className="text-sm text-danger">
          Your browser blocked copying. Select the link and copy it yourself.
        </p>
      )}
    </div>
  );
}

export default function InvitationsCard({ team }) {
  const load = useCallback(() => fetchInvitations(team.id), [team.id]);
  const { loading, data: invitations, error, reload, refresh } = useAsync(load);
  useTeamChanges(refresh, team.id);
  const [link, setLink] = useState(null);
  const [revoking, setRevoking] = useState(null);

  const form = useForm({ email: '', role: 'MEMBER' }, async (values, { reset }) => {
    setLink(null);
    const { invitation, token } = await createInvitation(team.id, values);
    // After "#" the token is never sent to a server when the link is opened.
    setLink({ ...invitation, url: `${window.location.origin}/invite#${token}` });
    reset();
    reload();
  });

  return (
    <Card aria-labelledby="invite-heading" className="space-y-5 p-5">
      <h2 id="invite-heading" className="font-semibold">
        Invite people
      </h2>
      <form onSubmit={form.handleSubmit} noValidate className="space-y-4">
        <Field label="Email" type="email" autoComplete="off" {...form.field('email')} />
        <Field as="select" label="Role" hint={ROLE_HELP[form.values.role]} {...form.field('role')}>
          {rolesBelow(team.role).map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </Field>
        <Alert>{form.formError}</Alert>
        <Button type="submit" busy={form.busy} className="w-full">
          Create invitation link
        </Button>
      </form>
      {link && <InviteLink key={link.id} link={link} />}

      <div>
        <h3 className="mb-2 text-sm font-medium">Pending invitations</h3>
        {loading && <Loading className="py-3" />}
        {error && <LoadError message={error} onRetry={reload} />}
        {invitations?.length === 0 && <p className="text-sm text-muted">None right now.</p>}
        <ul className="divide-y divide-line">
          {invitations?.map((invitation) => (
            <li key={invitation.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{invitation.email}</p>
                <p className="text-sm text-muted">
                  {ROLE_LABELS[invitation.role]} · expires {formatDate(invitation.expiresAt)}
                </p>
              </div>
              {outranks(team.role, invitation.role) && (
                <button
                  type="button"
                  onClick={() => setRevoking(invitation)}
                  aria-label={`Revoke invitation for ${invitation.email}`}
                  className="grid size-10 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
      {revoking && (
        <ConfirmDialog
          title="Revoke this invitation?"
          description={`The link sent to ${revoking.email} will stop working.`}
          confirmLabel="Revoke"
          onConfirm={async () => {
            await revokeInvitation(team.id, revoking.id);
            if (link?.id === revoking.id) setLink(null);
            reload();
          }}
          onClose={() => setRevoking(null)}
        />
      )}
    </Card>
  );
}
