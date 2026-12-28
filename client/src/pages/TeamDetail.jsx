import { ArrowLeft } from 'lucide-react';
import { useCallback } from 'react';
import { Link, useParams } from 'react-router';
import { fetchMembers, fetchTeam } from '../api/teams.js';
import InvitationsCard from '../components/teams/InvitationsCard.jsx';
import MembersCard from '../components/teams/MembersCard.jsx';
import TeamSettingsCard, { LeaveTeamButton } from '../components/teams/TeamSettingsCard.jsx';
import WorkloadCard from '../components/teams/WorkloadCard.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import RoleBadge from '../components/ui/RoleBadge.jsx';
import { LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.js';
import { useTeamChanges } from '../hooks/useLive.js';
import { canManageMembers } from '../lib/roles.js';

function TeamView({ teamId }) {
  const { user } = useAuth();
  const load = useCallback(() => Promise.all([fetchTeam(teamId), fetchMembers(teamId)]), [teamId]);
  const { loading, data, error, reload, refresh } = useAsync(load);
  useTeamChanges(refresh, teamId);

  if (loading) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;

  const [team, members] = data;
  const isOwner = team.role === 'OWNER';
  const manages = canManageMembers(team.role);

  return (
    <>
      <PageHeader
        title={team.name}
        description={team.description}
        actions={
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted">Your role</span>
            <RoleBadge role={team.role} />
            {!isOwner && <LeaveTeamButton team={team} userId={user.id} />}
          </div>
        }
      />
      <div className={`grid items-start gap-6 ${manages ? 'xl:grid-cols-[1fr_22rem]' : ''}`}>
        <div className="min-w-0 space-y-6">
          <MembersCard team={team} members={members} currentUserId={user.id} onChange={reload} />
          <WorkloadCard teamId={teamId} />
          {isOwner && <TeamSettingsCard team={team} members={members} onChange={reload} />}
        </div>
        {manages && <InvitationsCard team={team} />}
      </div>
    </>
  );
}

export default function TeamDetail() {
  const { teamId } = useParams();
  return (
    <>
      <Link
        to="/teams"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All teams
      </Link>
      <TeamView key={teamId} teamId={teamId} />
    </>
  );
}
