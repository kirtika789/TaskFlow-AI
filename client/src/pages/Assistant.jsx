import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { fetchAIStatus, fetchPlan } from '../api/ai.js';
import { fetchProjects } from '../api/projects.js';
import PlanHistory from '../components/assistant/PlanHistory.jsx';
import PlanReview from '../components/assistant/PlanReview.jsx';
import PromptForm from '../components/assistant/PromptForm.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';

function Plan({ planId, onAdded }) {
  const load = useCallback(() => Promise.all([fetchPlan(planId), fetchProjects()]), [planId]);
  const { loading, data, error, reload } = useAsync(load);
  if (loading) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  const [plan, projects] = data;
  if (!plan.plan)
    return <LoadError message="This request did not produce a plan." onRetry={reload} />;
  return (
    <PlanReview
      plan={plan}
      projects={projects.filter((project) => project.permissions.canManage)}
      onAdded={onAdded}
    />
  );
}

export default function Assistant() {
  const [params] = useSearchParams();
  const planId = params.get('plan');
  const status = useAsync(fetchAIStatus);
  const [historyVersion, setHistoryVersion] = useState(0);
  const refreshHistory = () => setHistoryVersion((current) => current + 1);

  return (
    <>
      <PageHeader
        title="AI Assistant"
        description="Describe an idea and get a suggested plan. You choose which tasks reach your board."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-8">
          {status.loading && <Loading className="py-8" />}
          {status.error && <LoadError message={status.error} onRetry={status.reload} />}
          {status.data !== null && (
            <PromptForm configured={status.data} onAttempt={refreshHistory} />
          )}
          {planId && <Plan key={planId} planId={planId} onAdded={refreshHistory} />}
        </div>
        <PlanHistory key={historyVersion} currentId={planId} />
      </div>
    </>
  );
}
