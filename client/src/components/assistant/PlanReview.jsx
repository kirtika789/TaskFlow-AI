import { useState } from 'react';
import { Link } from 'react-router';
import { addPlanTasks } from '../../api/ai.js';
import { getErrorMessage, getFieldErrors } from '../../api/client.js';
import { formatTime, plural } from '../../lib/format.js';
import { toPayload } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import Field from '../ui/Field.jsx';
import SuggestionCard from './SuggestionCard.jsx';

const toValues = ({ title, description, priority, estimatedHours }) => ({
  title,
  description,
  priority,
  estimatedHours: String(estimatedHours),
});

/** The API reports "tasks.2.title" for the third task sent. */
function errorsByKey(error, sent) {
  const result = {};
  for (const [path, message] of Object.entries(getFieldErrors(error))) {
    const [, index, name] = path.match(/^tasks\.(\d+)\.(\w+)$/) ?? [];
    if (name) result[sent[index].key] = { ...result[sent[index].key], [name]: message };
  }
  return result;
}

export default function PlanReview({ plan: initial, projects, onAdded }) {
  const [plan, setPlan] = useState(initial);
  const { phases, summary } = plan.plan;
  const all = phases.flatMap((phase) => phase.tasks);
  const [values, setValues] = useState(() =>
    Object.fromEntries(all.map((task) => [task.key, toValues(task)])),
  );
  // Nothing is decided at the start, so nothing can be added without an explicit approval.
  const [decisions, setDecisions] = useState({});
  const [projectId, setProjectId] = useState(
    projects.some((project) => project.id === plan.project?.id) ? plan.project.id : '',
  );
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [added, setAdded] = useState(null);
  const [busy, setBusy] = useState(false);

  const decisionFor = (key) => (plan.addedKeys.includes(key) ? 'added' : decisions[key]);
  const open = all.filter((task) => decisionFor(task.key) !== 'added');
  const approved = open.filter((task) => decisions[task.key] === 'approved');
  const undecided = open.filter((task) => !decisions[task.key]);

  const add = async (event) => {
    event.preventDefault();
    const tasks = approved.map(({ key }) => ({ key, ...toPayload(values[key]) }));
    setBusy(true);
    setErrors({});
    setFailure(null);
    setAdded(null);
    try {
      const result = await addPlanTasks(plan.id, { projectId, tasks });
      setPlan(result.generation);
      setAdded({ count: result.addedCount, project: result.generation.project });
      onAdded();
    } catch (error) {
      const found = errorsByKey(error, tasks);
      setErrors(found);
      setFailure(
        Object.keys(found).length > 0
          ? 'Nothing was added. Fix the highlighted suggestions and try again.'
          : `Nothing was added. ${getErrorMessage(error)}`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="review-heading" className="space-y-6">
      <div>
        <h2 id="review-heading" className="text-lg font-semibold">
          Review the suggestions
        </h2>
        <p className="mt-1 text-sm break-words text-muted">
          <span className="font-medium text-ink">Your idea:</span> {plan.prompt}
        </p>
        <p className="mt-1 text-sm break-words">{summary}</p>
        <p className="mt-1 text-xs text-muted">
          Written by {plan.model} on {formatTime(plan.createdAt)}. AI can be wrong, so check each
          task.
        </p>
      </div>

      {undecided.length > 0 && (
        <Button
          variant="secondary"
          onClick={() =>
            setDecisions((current) => ({
              ...current,
              ...Object.fromEntries(undecided.map((task) => [task.key, 'approved'])),
            }))
          }
        >
          Approve all undecided ({undecided.length})
        </Button>
      )}

      {phases.map((phase, index) => (
        <div key={index}>
          <h3 className="mb-2 text-sm font-semibold">
            {index + 1}. {phase.name}
          </h3>
          <ul className="space-y-3">
            {phase.tasks.map((task) => (
              <SuggestionCard
                key={task.key}
                values={values[task.key]}
                decision={decisionFor(task.key)}
                dependencies={task.dependsOn.map((key) => values[key].title)}
                errors={errors[task.key]}
                onEdit={(next) => setValues((current) => ({ ...current, [task.key]: next }))}
                onDecide={(next) => setDecisions((current) => ({ ...current, [task.key]: next }))}
              />
            ))}
          </ul>
        </div>
      ))}

      <Card
        as="form"
        onSubmit={add}
        className="sticky bottom-4 space-y-3 p-4 shadow-lg"
        aria-label="Add approved tasks"
      >
        {added && (
          <Alert tone="success">
            {plural(added.count, 'task')} added to the backlog.{' '}
            <Link to={`/projects/${added.project.id}`} className="font-medium underline">
              Open {added.project.name}
            </Link>
          </Alert>
        )}
        <Alert>{failure}</Alert>
        {projects.length === 0 ? (
          <p className="text-sm text-muted">
            You need a project you can manage before adding tasks.{' '}
            <Link to="/projects" className="font-medium text-brand hover:underline">
              Go to projects
            </Link>
          </p>
        ) : open.length === 0 ? (
          <p className="text-sm text-muted">Every suggestion has been added.</p>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <Field
              as="select"
              label="Add to project"
              className="min-w-48 flex-1"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">Choose a project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} ({project.team.name})
                </option>
              ))}
            </Field>
            <Button type="submit" busy={busy} disabled={approved.length === 0 || !projectId}>
              Add {plural(approved.length, 'approved task')}
            </Button>
          </div>
        )}
      </Card>
    </section>
  );
}
