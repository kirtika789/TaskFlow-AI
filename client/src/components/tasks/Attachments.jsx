import { FileText, Image, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../../api/client.js';
import { attachmentUrl, deleteAttachment, uploadAttachment } from '../../api/tasks.js';
import { useAuth } from '../../hooks/useAuth.js';
import { formatDate, formatSize } from '../../lib/format.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPT = '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.md,.csv,.docx,.xlsx,.pptx,.zip';

export default function Attachments({ task, onChange }) {
  const { user } = useAuth();
  const input = useRef(null);
  const [status, setStatus] = useState(null);
  const [errors, setErrors] = useState([]);
  const { attachments, permissions } = task;
  const busy = status !== null;

  const upload = async (files) => {
    const problems = [];
    let added = 0;
    for (const [index, file] of files.entries()) {
      setStatus(`Uploading ${index + 1} of ${files.length}…`);
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name}: files can be up to 2 MB.`);
        continue;
      }
      try {
        await uploadAttachment(task.id, file);
        added += 1;
      } catch (error) {
        const fields = getFieldErrors(error);
        problems.push(`${file.name}: ${fields.file ?? fields.name ?? getErrorMessage(error)}`);
      }
    }
    setErrors(problems);
    setStatus(null);
    if (added > 0) onChange();
  };

  const choose = (event) => {
    const files = [...event.target.files];
    // Lets the same file be chosen again after a failure.
    event.target.value = '';
    if (files.length > 0) upload(files);
  };

  const remove = async (attachment) => {
    setStatus('Deleting…');
    setErrors([]);
    try {
      await deleteAttachment(task.id, attachment.id);
      onChange();
    } catch (error) {
      setErrors([getErrorMessage(error)]);
    } finally {
      setStatus(null);
    }
  };

  return (
    <section aria-labelledby="files-heading">
      <h3 id="files-heading" className="mb-2 text-sm font-semibold">
        Files
      </h3>
      {attachments.length === 0 && !permissions.canContribute && (
        <p className="text-sm text-muted">None.</p>
      )}
      <ul>
        {attachments.map((attachment) => {
          const isImage = attachment.mimeType.startsWith('image/');
          const Icon = isImage ? Image : FileText;
          return (
            <li key={attachment.id} className="flex min-h-11 items-center gap-3 text-sm">
              <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <a
                  href={attachmentUrl(task.id, attachment.id)}
                  {...(isImage
                    ? { target: '_blank', rel: 'noreferrer' }
                    : { download: attachment.name })}
                  className="font-medium break-words hover:underline"
                >
                  {attachment.name}
                </a>
                <p className="text-xs text-muted">
                  {formatSize(attachment.size)} · {attachment.uploader?.name ?? 'Deleted user'} ·{' '}
                  {formatDate(attachment.createdAt)}
                </p>
              </div>
              {(permissions.canManage || attachment.uploader?.id === user.id) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => remove(attachment)}
                  aria-label={`Delete file ${attachment.name}`}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {permissions.canContribute && (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <input
            ref={input}
            type="file"
            multiple
            accept={ACCEPT}
            onChange={choose}
            aria-label="Choose files to add"
            className="hidden"
          />
          <Button variant="secondary" busy={busy} onClick={() => input.current.click()}>
            <Upload className="size-4" aria-hidden="true" />
            {status ?? 'Add files'}
          </Button>
          <p className="text-xs text-muted">
            Images, PDF, Office, text, CSV or ZIP, up to 2 MB each
          </p>
        </div>
      )}
      <Alert className="mt-3">
        {errors.length > 0 && errors.map((message) => <p key={message}>{message}</p>)}
      </Alert>
    </section>
  );
}
