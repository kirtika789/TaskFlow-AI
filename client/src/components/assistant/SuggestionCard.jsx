import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { PRIORITIES } from '../../lib/work.js';
import { PriorityBadge } from '../ui/Badges.jsx';
import Button from '../ui/Button.jsx';
import Field from '../ui/Field.jsx';
import OptionList from '../ui/OptionList.jsx';

const frames = {
  approved: 'border-brand bg-brand-soft/40',
  rejected: 'border-line bg-canvas',
  added: 'border-line bg-canvas',
};

function DecisionButton({ active, icon: Icon, label, title, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${label} ${title}`}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
        active ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface hover:bg-canvas'
      }`}
    >
      <Icon className="size-4" aria-hidden="true" />
      {label}
    </button>
  );
}

/** decision: undefined (undecided) | approved | rejected | added */
export default function SuggestionCard({
  values,
  decision,
  dependencies,
  errors,
  onEdit,
  onDecide,
}) {
  const [editing, setEditing] = useState(false);
  const showForm = decision !== 'added' && (editing || errors);
  const field = (name) => ({
    name,
    value: values[name],
    error: errors?.[name],
    onChange: (event) => onEdit({ ...values, [name]: event.target.value }),
  });
  // Pressing the chosen decision again returns the suggestion to undecided.
  const toggle = (value) => onDecide(decision === value ? undefined : value);

  return (
    <li className={`rounded-xl border p-4 ${frames[decision] ?? 'border-line bg-surface'}`}>
      {showForm ? (
        <div className="space-y-3">
          <Field label="Title" {...field('title')} />
          <Field as="textarea" label="Description" {...field('description')} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field as="select" label="Priority" {...field('priority')}>
              <OptionList from={PRIORITIES} />
            </Field>
            <Field
              label="Estimate (hours)"
              type="number"
              min="0"
              step="0.5"
              {...field('estimatedHours')}
            />
          </div>
        </div>
      ) : (
        <div className={decision === 'rejected' ? 'opacity-60' : ''}>
          <h4
            className={`text-sm font-medium break-words ${decision === 'rejected' ? 'line-through' : ''}`}
          >
            {values.title}
          </h4>
          {values.description && (
            <p className="mt-1 text-sm break-words text-muted">{values.description}</p>
          )}
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <PriorityBadge priority={values.priority} />
            {values.estimatedHours !== '' && <span>About {values.estimatedHours} h</span>}
          </p>
        </div>
      )}
      {dependencies.length > 0 && (
        <p className="mt-2 text-xs text-muted">Do first: {dependencies.join('; ')}</p>
      )}
      {decision === 'added' ? (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-success">
          <Check className="size-4" aria-hidden="true" />
          Added to the board
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <DecisionButton
            icon={Check}
            label="Approve"
            title={values.title}
            active={decision === 'approved'}
            onClick={() => toggle('approved')}
          />
          <DecisionButton
            icon={X}
            label="Reject"
            title={values.title}
            active={decision === 'rejected'}
            onClick={() => toggle('rejected')}
          />
          {!errors && (
            <Button
              variant="ghost"
              className="ml-auto min-h-9"
              aria-label={`${editing ? 'Finish editing' : 'Edit'} ${values.title}`}
              onClick={() => setEditing(!editing)}
            >
              {editing ? 'Done' : 'Edit'}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
