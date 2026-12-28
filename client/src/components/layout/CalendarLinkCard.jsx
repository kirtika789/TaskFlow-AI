import { useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import { createCalendarLink, fetchCalendarLink, removeCalendarLink } from '../../api/insights.js';
import { useAsync } from '../../hooks/useAsync.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import CopyField from '../ui/CopyField.jsx';
import { LoadError, Loading } from '../ui/States.jsx';

export default function CalendarLinkCard() {
  const { loading, data, error, reload, setData } = useAsync(fetchCalendarLink);
  const [url, setUrl] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  const create = async () => {
    const { token } = await createCalendarLink();
    setUrl(`${window.location.origin}/api/calendar/feed/${token}.ics`);
    setData(() => ({ active: true }));
  };
  const createFirst = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await create();
    } catch (problem) {
      setFailure(getErrorMessage(problem));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    await removeCalendarLink();
    setUrl(null);
    setData(() => ({ active: false }));
  };

  return (
    <Card className="p-6" aria-labelledby="calendar-link-heading">
      <h2 id="calendar-link-heading" className="font-semibold">
        Calendar link
      </h2>
      <p className="mt-1 text-sm text-muted">
        Shows your task deadlines and project deadlines in Google Calendar, Outlook or Apple
        Calendar. Those apps decide how often they update, which can take a day.
      </p>
      {loading && <Loading className="py-6" />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <div className="mt-4 space-y-4">
          {url && (
            <>
              <CopyField label="Calendar link" value={url} />
              <p className="text-sm">
                Copy it now, because it is shown only once. In Google Calendar on a computer, choose
                “Other calendars”, then “From URL”. Anyone with this link can see these deadlines.
              </p>
            </>
          )}
          {data.active && !url && (
            <p className="text-sm">A link is active. Create a new one if you no longer have it.</p>
          )}
          <Alert>{failure}</Alert>
          <div className="flex flex-wrap gap-3">
            {data.active ? (
              <>
                <Button variant="secondary" onClick={() => setConfirming('replace')}>
                  Create a new link
                </Button>
                <Button variant="ghost" onClick={() => setConfirming('remove')}>
                  Turn off
                </Button>
              </>
            ) : (
              <Button busy={busy} onClick={createFirst}>
                Create link
              </Button>
            )}
          </div>
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          title={confirming === 'replace' ? 'Create a new link?' : 'Turn off the calendar link?'}
          description="Calendars that use the current link stop updating."
          confirmLabel={confirming === 'replace' ? 'Create a new link' : 'Turn off'}
          tone={confirming === 'replace' ? 'primary' : 'danger'}
          onConfirm={confirming === 'replace' ? create : remove}
          onClose={() => setConfirming(null)}
        />
      )}
    </Card>
  );
}
