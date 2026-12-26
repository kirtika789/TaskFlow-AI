import Card from './Card.jsx';

export default function StatTile({ label, value, detail, alert = false }) {
  return (
    <Card as="div" className="p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1">
        <span className={`text-2xl font-semibold ${alert ? 'text-danger' : ''}`}>{value}</span>
        {detail && <span className="mt-0.5 block text-xs text-muted">{detail}</span>}
      </dd>
    </Card>
  );
}
