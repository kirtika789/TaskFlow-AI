import { Link } from 'react-router';
import { fetchAnalytics } from '../api/insights.js';
import { fetchProjects } from '../api/projects.js';
import { fetchMyTasks } from '../api/tasks.js';
import { fetchTeams } from '../api/teams.js';
import TaskList from '../components/tasks/TaskList.jsx';
import { ProgressBar, StatusBadge } from '../components/ui/Badges.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import RoleBadge from '../components/ui/RoleBadge.jsx';
import StatTile from '../components/ui/StatTile.jsx';
import { LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.js';
import { useLiveEvent, useTeamChanges } from '../hooks/useLive.js';
import { plural } from '../lib/format.js';
import { PROJECT_STATUSES } from '../lib/work.js';

const fetchNextTasks = () => fetchMyTasks({ open: true, sort: 'dueDate', pageSize: 5 });

function YourTeams() {
  const { loading, data: teams, error, reload, refresh } = useAsync(fetchTeams);
  useTeamChanges(refresh);
  if (loading) return <Loading className="py-6" />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (teams.length === 0) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <p className="text-sm text-muted">
          You are not in a team yet. Create one to start planning projects.
        </p>
        <Button as={Link} to="/teams">
          Go to teams
        </Button>
      </Card>
    );
  }
  return (
    <Card as="ul" className="divide-y divide-line overflow-hidden">
      {teams.map((team) => (
        <li key={team.id}>
          <Link
            to={`/teams/${team.id}`}
            className="flex items-center gap-4 px-5 py-4 text-sm transition-colors hover:bg-canvas focus-visible:-outline-offset-2"
          >
            <span className="min-w-0 flex-1 truncate font-medium">{team.name}</span>
            <span className="text-muted">{plural(team.memberCount, 'member')}</span>
            <RoleBadge role={team.role} />
          </Link>
        </li>
      ))}
    </Card>
  );
}

function Section({ title, link, children }) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="font-semibold">{title}</h2>
        {link && (
          <Link to={link} className="text-sm font-medium text-brand hover:underline">
            View all
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function NextTasks() {
  const { loading, data, error, reload, refresh } = useAsync(fetchNextTasks);
  useLiveEvent('notification:new', refresh);
  if (loading) return <Loading className="py-6" />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (data.tasks.length === 0) {
    return <Card className="p-5 text-sm text-muted">Nothing is assigned to you right now.</Card>;
  }
  return (
    <TaskList
      showProject
      tasks={data.tasks}
      renderTitle={(task) => (
        <Link
          to={`/projects/${task.projectId}?task=${task.id}`}
          className="after:absolute after:inset-0"
        >
          {task.title}
        </Link>
      )}
    />
  );
}

function RecentProjects() {
  const { loading, data: projects, error, reload, refresh } = useAsync(fetchProjects);
  useLiveEvent('notification:new', refresh);
  if (loading) return <Loading className="py-6" />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (projects.length === 0) {
    return <Card className="p-5 text-sm text-muted">You are not in any projects yet.</Card>;
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {projects.slice(0, 3).map((project) => (
        <Card
          as="li"
          key={project.id}
          className="relative space-y-3 p-5 transition-colors hover:border-brand/50"
        >
          <StatusBadge status={PROJECT_STATUSES[project.status]} />
          <p className="font-medium break-words">
            <Link to={`/projects/${project.id}`} className="after:absolute after:inset-0">
              {project.name}
            </Link>
          </p>
          <ProgressBar project={project} />
        </Card>
      ))}
    </ul>
  );
}

const fetchSummary = () => fetchAnalytics();

function Summary() {
  const { data, refresh } = useAsync(fetchSummary);
  useLiveEvent('notification:new', refresh);
  // The sections below explain an empty account or a failure, so this simply stays away.
  if (!data?.totals.projects) return null;
  const { totals } = data;
  return (
    <Section title="Overview" link="/analytics">
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Active projects"
          value={totals.activeProjects}
          detail={`${totals.projects} in total`}
        />
        <StatTile
          label="Pending tasks"
          value={totals.pending}
          detail={`${totals.tasks} in total`}
        />
        <StatTile label="Overdue tasks" value={totals.overdue} alert={totals.overdue > 0} />
        <StatTile
          label="Completion"
          value={`${totals.completionRate}%`}
          detail={`${totals.completed} completed`}
        />
      </dl>
    </Section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name}`}
        description="What needs your attention, and how your projects are going."
      />

      <Summary />
      <Section title="Your next tasks" link="/tasks">
        <NextTasks />
      </Section>
      <Section title="Recent projects" link="/projects">
        <RecentProjects />
      </Section>
      <Section title="Your teams" link="/teams">
        <YourTeams />
      </Section>
    </>
  );
}
