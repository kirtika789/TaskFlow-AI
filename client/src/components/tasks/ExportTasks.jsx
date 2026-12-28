import { Download } from 'lucide-react';
import { useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import { downloadTasks } from '../../lib/csv.js';
import Button from '../ui/Button.jsx';

/** Downloads the tasks that match the current filters. `getTasks` may load them first. */
export default function ExportTasks({ name, getTasks, disabled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      downloadTasks(name, await getTasks());
    } catch (failure) {
      setError(`Nothing was downloaded. ${getErrorMessage(failure)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="secondary" busy={busy} disabled={disabled} onClick={run}>
        <Download className="size-4" aria-hidden="true" />
        {busy ? 'Preparing…' : 'Download CSV'}
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
    </>
  );
}
