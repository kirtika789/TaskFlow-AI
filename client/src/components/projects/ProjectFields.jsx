import { PRIORITIES, PROJECT_STATUSES } from '../../lib/work.js';
import Field from '../ui/Field.jsx';
import OptionList from '../ui/OptionList.jsx';

export default function ProjectFields({ form }) {
  return (
    <>
      <Field label="Project name" {...form.field('name')} />
      <Field as="textarea" label="Description (optional)" {...form.field('description')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field as="select" label="Status" {...form.field('status')}>
          <OptionList from={PROJECT_STATUSES} />
        </Field>
        <Field as="select" label="Priority" {...form.field('priority')}>
          <OptionList from={PRIORITIES} />
        </Field>
        <Field label="Start date (optional)" type="date" {...form.field('startDate')} />
        <Field label="Due date (optional)" type="date" {...form.field('dueDate')} />
      </div>
    </>
  );
}
