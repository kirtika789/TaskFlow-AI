import { PRIORITIES, TASK_STATUSES } from '../../lib/work.js';
import Field from '../ui/Field.jsx';
import OptionList from '../ui/OptionList.jsx';

/** `canManage` unlocks every field; `canContribute` only the ones an assignee may change. */
export default function TaskFields({ form, members, canManage = true, canContribute = true }) {
  return (
    <>
      <Field label="Title" disabled={!canManage} {...form.field('title')} />
      <Field
        as="textarea"
        label="Description (optional)"
        disabled={!canContribute}
        {...form.field('description')}
      />
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        <Field as="select" label="Status" disabled={!canContribute} {...form.field('status')}>
          <OptionList from={TASK_STATUSES} />
        </Field>
        <Field as="select" label="Priority" disabled={!canManage} {...form.field('priority')}>
          <OptionList from={PRIORITIES} />
        </Field>
        <Field as="select" label="Assignee" disabled={!canManage} {...form.field('assigneeId')}>
          <option value="">Unassigned</option>
          {members.map(({ user }) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </Field>
        <Field label="Start date" type="date" disabled={!canManage} {...form.field('startDate')} />
        <Field label="Due date" type="date" disabled={!canManage} {...form.field('dueDate')} />
        <Field
          label="Estimate (hours)"
          type="number"
          min="0"
          step="0.5"
          disabled={!canContribute}
          {...form.field('estimatedHours')}
        />
      </div>
    </>
  );
}
