import { useCallback, useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import { fetchActivity } from '../../api/projects.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useLiveEvent } from '../../hooks/useLive.js';
import { formatTime, plural } from '../../lib/format.js';
import { TASK_STATUSES } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import { LoadError, Loading } from '../ui/States.jsx';

const FORMER_MEMBER = { name: 'Deleted user', avatar: 'slate' };
const FIELD_LABELS = {
  assigneeId: 'assignee',
  startDate: 'start date',
  dueDate: 'due date',
  estimatedHours: 'estimate',
};
const listFields = (fields) => fields.map((name) => FIELD_LABELS[name] ?? name).join(', ');
const status = (key) => TASK_STATUSES[key]?.label ?? key;

const DESCRIPTIONS = {
  'project.created': () => 'created the project',
  'project.updated': ({ fields }) => `updated the project (${listFields(fields)})`,
  'member.added': ({ name }) => `added ${name}`,
  'member.removed': ({ name }) => `removed ${name}`,
  'task.created': ({ title }) => `created “${title}”`,
  'task.updated': ({ title, fields }) => `updated “${title}” (${listFields(fields)})`,
  'task.moved': ({ title, from, to, fromName, toName }) =>
    `moved “${title}” from ${fromName ?? status(from)} to ${toName ?? status(to)}`,
  'columns.changed': () => 'changed the board columns',
  'task.deleted': ({ title }) => `deleted “${title}”`,
  'dependency.added': ({ title, dependsOn }) => `made “${title}” wait for “${dependsOn}”`,
  'dependency.removed': ({ title, dependsOn }) => `stopped “${title}” waiting for “${dependsOn}”`,
  'attachment.added': ({ title, name }) => `added the file “${name}” to “${title}”`,
  'attachment.deleted': ({ title, name }) => `deleted the file “${name}” from “${title}”`,
  'comment.created': ({ title }) => `commented on “${title}”`,
  'report.created': () => 'created a weekly report',
  'report.deleted': () => 'deleted a weekly report',
  'ai.tasks_added': ({ count }) => `added ${plural(count, 'task')} from an AI plan`,
};

export default function ProjectActivity({ projectId }) {
  const load = useCallback(() => fetchActivity(projectId), [projectId]);
  const { loading, data, error, reload, refresh, setData } = useAsync(load);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  useLiveEvent('project:changed', (event) => event.projectId === projectId && refresh());

  const loadOlder = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const older = await fetchActivity(projectId, data.nextCursor);
      setData((current) => ({ ...older, activity: [...current.activity, ...older.activity] }));
    } catch (problem) {
      setFailure(getErrorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  return (
    <>
      <Card as="ol" className="divide-y divide-line">
        {data.activity.map(({ id, action, metadata, createdAt, user }) => {
          const author = user ?? FORMER_MEMBER;
          return (
            <li key={id} className="flex items-start gap-3 px-4 py-3 text-sm sm:px-5">
              <Avatar user={author} className="size-8 text-[11px]" />
              <p className="min-w-0 flex-1 pt-1 break-words">
                <span className="font-medium">{author.name}</span>{' '}
                {DESCRIPTIONS[action]?.(metadata ?? {}) ?? 'made a change'}
              </p>
              <time dateTime={createdAt} className="shrink-0 pt-1.5 text-xs text-muted">
                {formatTime(createdAt)}
              </time>
            </li>
          );
        })}
      </Card>
      <Alert className="mt-3">{failure}</Alert>
      {data.nextCursor && (
        <Button variant="ghost" disabled={busy} onClick={loadOlder} className="mt-3">
          Show older activity
        </Button>
      )}
    </>
  );
}
