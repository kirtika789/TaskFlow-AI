import { Sparkles, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { fetchAIStatus } from '../../api/ai.js';
import { getErrorMessage } from '../../api/client.js';
import { deleteReport, fetchReports, generateReport } from '../../api/projects.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useLiveEvent } from '../../hooks/useLive.js';
import { formatDay, formatTime } from '../../lib/format.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import StatTile from '../ui/StatTile.jsx';
import { EmptyState, LoadError, Loading } from '../ui/States.jsx';

const period = ({ stats }) => `${formatDay(stats.from)} to ${formatDay(stats.to)}`;

function Points({ title, items, empty }) {
  return (
    <section>
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="list-disc space-y-1.5 pl-5 text-sm marker:text-muted">
          {items.map((text, i) => (
            <li key={i} className="break-words">
              {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Report({ report, onDelete }) {
  const { stats, content, author, createdAt } = report;
  return (
    <article aria-label={`Report for ${period(report)}`} className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <StatTile
          label="Finished"
          value={stats.completed}
          detail={`${stats.completedBefore} the week before`}
        />
        <StatTile label="Added" value={stats.created} />
        <StatTile label="Overdue" value={stats.overdue} alert={stats.overdue > 0} />
        <StatTile label="Due in next 7 days" value={stats.dueSoon} />
        <StatTile
          label="Progress"
          value={`${stats.progress}%`}
          detail={`${stats.done} of ${stats.total} done`}
        />
      </dl>
      <Card as="div" className="space-y-6 p-6">
        <p className="max-w-prose text-sm break-words">{content.summary}</p>
        <div className="grid gap-6 md:grid-cols-2">
          <Points title="Went well" items={content.highlights} empty="Nothing to report." />
          <Points title="Needs attention" items={content.risks} empty="Nothing to report." />
        </div>
        <Points title="Suggested next steps" items={content.suggestions} empty="None." />
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <p className="min-w-0 flex-1 basis-60 text-xs text-muted">
            Text written by AI, so check it before relying on it. The numbers above are counted from
            your tasks as they were on {formatTime(createdAt)}. Requested by{' '}
            {author?.name ?? 'a deleted user'}.
          </p>
          {onDelete && (
            <Button variant="ghost" onClick={onDelete}>
              <Trash2 className="size-4" aria-hidden="true" />
              Delete report
            </Button>
          )}
        </div>
      </Card>
    </article>
  );
}

export default function ProjectReports({ project }) {
  const { canManage } = project.permissions;
  const load = useCallback(
    () => Promise.all([fetchReports(project.id), canManage ? fetchAIStatus() : false]),
    [project.id, canManage],
  );
  const { loading, data, error, reload, refresh } = useAsync(load);
  useLiveEvent(
    'project:changed',
    (event) => event.projectId === project.id && event.type.startsWith('report.') && refresh(),
  );
  const [chosenId, setChosenId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const generate = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const report = await generateReport(project.id);
      setChosenId(report.id);
      reload();
    } catch (problem) {
      setFailure(getErrorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  const [reports, configured] = data;
  const report = reports.find(({ id }) => id === chosenId) ?? reports[0];
  const button = canManage && (
    <Button busy={busy} disabled={!configured} onClick={generate}>
      <Sparkles className="size-4" aria-hidden="true" />
      {busy ? 'Writing the report…' : 'Write report for the last 7 days'}
    </Button>
  );

  return (
    <>
      {canManage && !configured && (
        <Alert className="mb-4">
          The AI service is not set up, so new reports cannot be written.
        </Alert>
      )}
      <Alert className="mb-4">{failure}</Alert>
      {report ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <select
              aria-label="Report to show"
              value={report.id}
              onChange={(event) => setChosenId(event.target.value)}
              className="h-10 max-w-full rounded-lg border border-line bg-surface px-3 text-sm"
            >
              {reports.map((item) => (
                <option key={item.id} value={item.id}>
                  {period(item)}, written {formatTime(item.createdAt)}
                </option>
              ))}
            </select>
            <div className="sm:ml-auto">{button}</div>
          </div>
          <Report report={report} onDelete={canManage ? () => setDeleting(true) : undefined} />
        </>
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No weekly reports yet"
          description={
            canManage
              ? 'AI sums up the last 7 days: what was finished, what needs attention and what to do next. Task titles, priorities and deadlines are sent to Google Gemini; people’s names are not.'
              : 'A project manager can create one.'
          }
          action={button}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete this report?"
          description="It is removed for everyone in the project."
          confirmLabel="Delete report"
          onConfirm={async () => {
            await deleteReport(project.id, report.id);
            reload();
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  );
}
