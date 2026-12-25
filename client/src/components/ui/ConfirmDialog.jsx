import { useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import Alert from './Alert.jsx';
import Button from './Button.jsx';
import Field from './Field.jsx';
import Modal from './Modal.jsx';

/** `requiredText` makes the user type a value first, for actions that destroy a lot. */
export default function ConfirmDialog({
  title,
  description,
  confirmLabel,
  tone = 'danger',
  requiredText,
  onConfirm,
  onClose,
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const confirm = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={confirm} className="mt-2 space-y-4">
        <p className="text-sm text-muted">{description}</p>
        {requiredText && (
          <Field
            label={`Type “${requiredText}” to confirm`}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
          />
        )}
        <Alert>{error}</Alert>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={tone}
            busy={busy}
            disabled={Boolean(requiredText) && typed.trim() !== requiredText}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
