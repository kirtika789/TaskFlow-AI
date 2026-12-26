import { useCallback, useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import { createComment, deleteComment, fetchComments } from '../../api/tasks.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useLiveEvent } from '../../hooks/useLive.js';
import { formatTime } from '../../lib/format.js';
import Alert from '../ui/Alert.jsx';
import Avatar from '../ui/Avatar.jsx';
import Button from '../ui/Button.jsx';
import { LoadError, Loading } from '../ui/States.jsx';

const FORMER_MEMBER = { name: 'Deleted user', avatar: 'slate' };

export default function Comments({ task, onChange }) {
  const { user } = useAuth();
  const load = useCallback(() => fetchComments(task.id), [task.id]);
  const { loading, data, error, reload, refresh, setData } = useAsync(load);
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  /** Adds new comments on top, keeping any older ones this person has opened. */
  const addNewest = async () => {
    try {
      const newest = await fetchComments(task.id);
      setData((current) => {
        if (!current) return newest;
        const known = new Set(current.comments.map((comment) => comment.id));
        const added = newest.comments.filter((comment) => !known.has(comment.id));
        return { ...current, comments: [...added, ...current.comments] };
      });
    } catch {
      // The next live update or reopening the task shows them.
    }
  };
  useLiveEvent('connect', refresh);
  useLiveEvent('project:changed', (event) => {
    if (event.taskId !== task.id) return;
    if (event.type === 'comment.created') addNewest();
    if (event.type === 'comment.deleted') refresh();
  });

  const run = async (action) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (problem) {
      setFailure(getErrorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  const post = (event) => {
    event.preventDefault();
    run(async () => {
      const comment = await createComment(task.id, content);
      setData((current) => ({
        ...current,
        comments: [
          comment,
          // A live update may have brought it already.
          ...current.comments.filter((other) => other.id !== comment.id),
        ],
      }));
      setContent('');
      onChange();
    });
  };
  const remove = (id) =>
    run(async () => {
      await deleteComment(task.id, id);
      setData((current) => ({
        ...current,
        comments: current.comments.filter((comment) => comment.id !== id),
      }));
      onChange();
    });
  const loadOlder = () =>
    run(async () => {
      const older = await fetchComments(task.id, data.nextCursor);
      setData((current) => ({ ...older, comments: [...current.comments, ...older.comments] }));
    });

  return (
    <section aria-labelledby="comments-heading">
      <h3 id="comments-heading" className="mb-2 text-sm font-semibold">
        Comments
      </h3>
      {loading && <Loading className="py-4" />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <>
          <form onSubmit={post} className="space-y-2">
            <textarea
              aria-label="Write a comment"
              placeholder="Write a comment"
              maxLength={5000}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              className="min-h-20 w-full rounded-lg border border-line px-3 py-2 text-sm placeholder:text-muted"
            />
            <Button type="submit" variant="secondary" disabled={busy || !content.trim()}>
              Post comment
            </Button>
          </form>
          <Alert className="mt-3">{failure}</Alert>
          <ul className="mt-4 space-y-4">
            {data.comments.map((comment) => {
              const author = comment.user ?? FORMER_MEMBER;
              return (
                <li key={comment.id} className="flex gap-3">
                  <Avatar user={author} className="size-8 text-[11px]" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span className="font-medium">{author.name}</span>
                      <time dateTime={comment.createdAt} className="text-xs text-muted">
                        {formatTime(comment.createdAt)}
                      </time>
                      {(task.permissions.canManage || comment.user?.id === user.id) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => remove(comment.id)}
                          className="ml-auto rounded px-1 text-xs text-muted hover:text-danger"
                        >
                          Delete
                        </button>
                      )}
                    </p>
                    <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">
                      {comment.content}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          {data.nextCursor && (
            <Button variant="ghost" disabled={busy} onClick={loadOlder} className="mt-3">
              Show older comments
            </Button>
          )}
        </>
      )}
    </section>
  );
}
