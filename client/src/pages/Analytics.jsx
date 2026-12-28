import { ChartColumn } from 'lucide-react';
import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { fetchAnalytics } from '../api/insights.js';
import { fetchProjects } from '../api/projects.js';
import { fetchTeams } from '../api/teams.js';
import { DownloadLink } from '../components/charts/ChartCard.jsx';
import CountChart from '../components/charts/CountChart.jsx';
import MembersChart from '../components/charts/MembersChart.jsx';
import TrendChart from '../components/charts/TrendChart.jsx';
import { DueDate, ProgressBar, StatusBadge } from '../components/ui/Badges.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatTile from '../components/ui/StatTile.jsx';
import { EmptyState, LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useWorkChanges } from '../hooks/useLive.js';
import { PRIORITIES, PROJECT_STATUSES, TASK_STATUSES } from '../lib/work.js';

const loadScopes = () => Promise.all([fetchTeams(), fetchProjects()]);

function ScopeFilter({ value, onChange }) {
  const { data, refresh } = useAsync(loadScopes);
  useWorkChanges(refresh);
  const [teams, projects] = data ?? [[], []];
  return (
    <select
      aria-label="Show analytics for"
      value={data ? value : ''}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 max-w-full rounded-lg border border-line bg-surface px-3 text-sm sm:max-w-72"
    >
      <option value="">All my projects</option>
      {teams.length > 0 && (
        <optgroup label="Teams">
          {teams.map((team) => (
            <option key={team.id} value={`team:${team.id}`}>
              {team.name}
            </option>
          ))}
        </optgroup>
      )}
      {projects.length > 0 && (
        <optgroup label="Projects">
          {projects.map((project) => (
            <option key={project.id} value={`project:${project.id}`}>
              {project.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}

function Report({ analytics }) {
  const { totals, byStatus, byPriority, members, unassigned, weeks, projects } = analytics;
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          label="Projects"
          value={totals.projects}
          detail={`${totals.activeProjects} active`}
        />
        <StatTile label="Tasks" value={totals.tasks} />
        <StatTile label="Completed" value={totals.completed} />
        <StatTile label="Pending" value={totals.pending} />
        <StatTile
          label="Overdue"
          value={totals.overdue}
          detail="Included in pending"
          alert={totals.overdue > 0}
        />
        <StatTile label="Completion" value={`${totals.completionRate}%`} />
      </dl>

      {totals.tasks === 0 ? (
        <Card className="px-6 py-12 text-center text-sm text-muted">
          Charts appear once there are tasks.
        </Card>
      ) : (
        <>
          <TrendChart weeks={weeks} />
          <div className="grid gap-6 lg:grid-cols-2">
            <CountChart title="Tasks by status" groups={TASK_STATUSES} counts={byStatus} />
            <CountChart
              title="Tasks by priority"
              subtitle="Includes completed tasks."
              groups={PRIORITIES}
              counts={byPriority}
            />
          </div>
          <MembersChart members={members} unassigned={unassigned} />
        </>
      )}

      <section aria-labelledby="progress-heading">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 id="progress-heading" className="font-semibold">
            Project progress
          </h2>
          <DownloadLink
            title="Project progress"
            columns={['Project', 'Status', 'Due date', 'Tasks', 'Completed', 'Progress %']}
            rows={projects.map((project) => [
              project.name,
              PROJECT_STATUSES[project.status].label,
              project.dueDate,
              project.taskCount,
              project.doneCount,
              project.progress,
            ])}
          />
        </div>
        <Card as="ul" className="divide-y divide-line overflow-hidden">
          {projects.map((project) => (
            <li
              key={project.id}
              className="relative grid items-center gap-x-6 gap-y-2 px-5 py-4 hover:bg-canvas sm:grid-cols-[1fr_auto_14rem]"
            >
              <Link
                to={`/projects/${project.id}`}
                className="min-w-0 text-sm font-medium break-words after:absolute after:inset-0"
              >
                {project.name}
              </Link>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <DueDate item={project} />
                <StatusBadge status={PROJECT_STATUSES[project.status]} />
              </span>
              <ProgressBar project={project} />
            </li>
          ))}
        </Card>
      </section>
    </div>
  );
}

export default function Analytics() {
  const [params, setParams] = useSearchParams();
  const teamId = params.get('team') ?? undefined;
  const projectId = params.get('project') ?? undefined;
  const load = useCallback(() => fetchAnalytics({ teamId, projectId }), [teamId, projectId]);
  const { loading, data, error, reload, refresh } = useAsync(load);
  useWorkChanges(refresh);

  const scope = projectId ? `project:${projectId}` : teamId ? `team:${teamId}` : '';
  const changeScope = (value) => {
    const [kind, id] = value.split(':');
    setParams(id ? { [kind]: id } : {});
  };

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Calculated from the tasks in projects you can open."
        actions={<ScopeFilter value={scope} onChange={changeScope} />}
      />
      {loading && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data?.totals.projects === 0 && (
        <EmptyState
          icon={ChartColumn}
          title="Nothing to measure yet"
          description="Create a project and add tasks to see progress, workload and trends here."
          action={
            <Button as={Link} to="/projects">
              Go to projects
            </Button>
          }
        />
      )}
      {data?.totals.projects > 0 && <Report analytics={data} />}
    </>
  );
}
