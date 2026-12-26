import { Database, RefreshCw, Server, Zap } from 'lucide-react';
import { useHealth } from '../../hooks/useHealth.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';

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

/** Whether the parts the app depends on are working. */
export default function SystemStatus() {
  const status = useHealth();
  return (
    <section aria-labelledby="status-heading">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="status-heading" className="font-semibold">
          System status
        </h2>
        <Button variant="secondary" onClick={status.refresh} disabled={status.loading}>
          <RefreshCw
            className={`size-4 ${status.loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Check again
        </Button>
      </div>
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
  );
}
