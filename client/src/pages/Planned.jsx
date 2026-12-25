import { Link } from 'react-router';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';

export default function Planned({ item }) {
  const Icon = item.icon;
  return (
    <>
      <PageHeader title={item.label} />
      <Card className="flex flex-col items-center px-6 py-14 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-brand-soft text-brand-strong">
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <h2 className="mt-4 font-semibold">Not built yet</h2>
        <p className="mt-1 max-w-md text-sm text-muted">
          {item.summary} This page is planned for phase {item.phase}.
        </p>
        <Button as={Link} to="/" variant="secondary" className="mt-6">
          Back to dashboard
        </Button>
      </Card>
    </>
  );
}
