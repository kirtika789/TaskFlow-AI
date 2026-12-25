import { ArrowRight, Database, RefreshCw, Server, Zap } from 'lucide-react';
import { Link } from 'react-router';
import { fetchTeams } from '../api/teams.js';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import RoleBadge from '../components/ui/RoleBadge.jsx';
import { LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.js';
import { useHealth } from '../hooks/useHealth.js';
import { plural } from '../lib/format.js';
import { navigation } from '../navigation.js';

const services = [
  { key: 'api', name: 'API', detail: 'Express server', icon: Server },
  { key: 'database', name: 'Database', detail: 'PostgreSQL', icon: Database },
  { key: 'redis', name: 'Cache', detail: 'Redis', icon: Zap },
];

const states = {
  up: { label: 'Connected', dot: 'bg-success', text: 'text-success' },
  down: { label: 'Unavailable', dot: 'bg-danger', text: 'text-danger' },
  disabled: { label: 'Not configured', dot: 'bg-warning', text: 'text-warning' },
  checking: { label: 'Checking…', dot: 'bg-muted', text: 'text-muted' },
  unknown: { label: 'Unknown', dot: 'bg-muted', text: 'text-muted' },
};

function serviceState(key, { health, error }) {
  if (health) return health.services[key];
  if (error) return key === 'api' ? 'down' : 'unknown';
  return 'checking';
}

function ServiceCard({ service, state }) {
  const { label, dot, text } = states[state] ?? states.unknown;
  const Icon = service.icon;
  return (
    <Card as="li" className="flex items-center gap-4 p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-strong">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="font-medium">{service.name}</p>
        <p className="text-sm text-muted">{service.detail}</p>
      </div>
      <p className={`ml-auto flex items-center gap-2 text-sm font-medium ${text}`}>
        <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
        {label}
      </p>
    </Card>
  );
}

function YourTeams() {
  const { loading, data: teams, error, reload } = useAsync(fetchTeams);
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

export default function Dashboard() {
  const { user } = useAuth();
  const status = useHealth();
  const upcoming = navigation
    .filter((item) => item.phase)
    .sort((first, second) => first.phase - second.phase);

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name}`}
        description="Project statistics will appear here once projects are in place."
        actions={
          <Button variant="secondary" onClick={status.refresh} disabled={status.loading}>
            <RefreshCw
              className={`size-4 ${status.loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Check again
          </Button>
        }
      />

      <section aria-labelledby="teams-heading" className="mb-8">
        <h2 id="teams-heading" className="mb-3 font-semibold">
          Your teams
        </h2>
        <YourTeams />
      </section>

      <section aria-labelledby="status-heading">
        <h2 id="status-heading" className="mb-3 font-semibold">
          System status
        </h2>
        <div aria-live="polite">
          {status.error && (
            <p className="mb-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
              {status.error}
            </p>
          )}
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {services.map((service) => (
              <ServiceCard
                key={service.key}
                service={service}
                state={serviceState(service.key, status)}
              />
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="roadmap-heading" className="mt-8">
        <h2 id="roadmap-heading" className="mb-3 font-semibold">
          Being built next
        </h2>
        <Card as="ul" className="divide-y divide-line overflow-hidden">
          {upcoming.map(({ path, label, summary, phase, icon: Icon }) => (
            <li key={path}>
              <Link
                to={path}
                className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas focus-visible:-outline-offset-2"
              >
                <Icon className="size-5 shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-sm text-muted">{summary}</span>
                </span>
                <span className="shrink-0 text-sm text-muted">Phase {phase}</span>
                <ArrowRight
                  className="hidden size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 sm:block"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </Card>
      </section>
    </>
  );
}
