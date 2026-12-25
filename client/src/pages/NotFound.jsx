import { Link } from 'react-router';
import Button from '../components/ui/Button.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';

export default function NotFound() {
  return (
    <>
      <PageHeader
        title="Page not found"
        description="The address may be mistyped, or the page may have moved."
      />
      <Button as={Link} to="/">
        Back to dashboard
      </Button>
    </>
  );
}
