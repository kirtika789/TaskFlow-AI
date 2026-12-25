import { ROLE_LABELS } from '../../lib/roles.js';

export default function RoleBadge({ role }) {
  const tone = role === 'OWNER' ? 'bg-brand-soft text-brand-strong' : 'bg-canvas text-muted';
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${tone}`}>
      {ROLE_LABELS[role]}
    </span>
  );
}
