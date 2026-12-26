import { Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router';
import { generatePlan } from '../../api/ai.js';
import { useForm } from '../../hooks/useForm.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import Field from '../ui/Field.jsx';

export default function PromptForm({ configured, onAttempt }) {
  const navigate = useNavigate();
  const form = useForm({ prompt: '' }, async (values) => {
    try {
      const plan = await generatePlan(values);
      navigate(`/assistant?plan=${plan.id}`);
    } finally {
      // Failed attempts are kept in the history too.
      onAttempt();
    }
  });

  return (
    <Card as="form" onSubmit={form.handleSubmit} noValidate className="space-y-4 p-5">
      <Field
        as="textarea"
        label="What do you want to build?"
        placeholder="An online shopping website for handmade gifts, with customer accounts and card payments"
        maxLength={4000}
        hint="More detail gives better tasks. Avoid confidential information: on Google's free tier, prompts may be used to improve its products."
        {...form.field('prompt')}
      />
      {!configured && (
        <Alert>
          The AI assistant is not set up yet. Add GEMINI_API_KEY to server/.env and restart the
          server.
        </Alert>
      )}
      <Alert>{form.formError}</Alert>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" busy={form.busy} disabled={!configured}>
          <Sparkles className={`size-4 ${form.busy ? 'animate-pulse' : ''}`} aria-hidden="true" />
          {form.busy ? 'Planning…' : 'Suggest tasks'}
        </Button>
        <p role="status" className="text-sm text-muted">
          {form.busy && 'This can take up to a minute or so. Keep this page open.'}
        </p>
      </div>
    </Card>
  );
}
