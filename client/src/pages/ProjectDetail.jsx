import { ArrowLeft, Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { getErrorMessage } from '../api/client.js';
import { fetchProject, fetchProjectMembers } from '../api/projects.js';
import { fetchProjectTasks, moveTask } from '../api/tasks.js';
import ColumnsCard from '../components/projects/ColumnsCard.jsx';
import ProjectActivity from '../components/projects/ProjectActivity.jsx';
import ProjectPeople from '../components/projects/ProjectPeople.jsx';
import ProjectReports from '../components/projects/ProjectReports.jsx';
import ProjectSettings from '../components/projects/ProjectSettings.jsx';
import Board from '../components/tasks/Board.jsx';
import ExportTasks from '../components/tasks/ExportTasks.jsx';
import NewTaskDialog from '../components/tasks/NewTaskDialog.jsx';
import TaskDialog from '../components/tasks/TaskDialog.jsx';
import TaskFilters from '../components/tasks/TaskFilters.jsx';
import TaskList from '../components/tasks/TaskList.jsx';
import Timeline from '../components/tasks/Timeline.jsx';
import Alert from '../components/ui/Alert.jsx';
import { DueDate, PriorityBadge, ProgressBar, StatusBadge } from '../components/ui/Badges.jsx';
import Button from '../components/ui/Button.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { LoadError, Loading } from '../components/ui/States.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../hooks/useAuth.js';
import { useProjectRoom } from '../hooks/useLive.js';
import { inBoardOrder } from '../lib/csv.js';
import {
  boardColumns,
  columnInput,
  columnOf,
  matchesFilters,
  NO_FILTERS,
  PROJECT_STATUSES,
  sortTasks,
} from '../lib/work.js';

const VIEWS = {
  board: 'Board',
  list: 'List',
  timeline: 'Timeline',
  people: 'People',
  activity: 'Activity',
  reports: 'Reports',
  settings: 'Settings',
};

function midpoint(previous, next) {
  if (previous && next) return (previous.position + next.position) / 2;
  if (previous) return previous.position + 1;
  return next ? next.position - 1 : 0;
}

function ProjectView({ projectId }) {
  const { user } = useAuth();
  const load = useCallback(async () => {
    const [project, members, tasks] = await Promise.all([
      fetchProject(projectId),
      fetchProjectMembers(projectId),
      fetchProjectTasks(projectId),
    ]);
    return { project, members, tasks };
  }, [projectId]);
  const { loading, data, error, reload, refresh, setData } = useAsync(load);
  useProjectRoom(projectId, refresh);
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState('dueDate');
  const [newTaskColumn, setNewTaskColumn] = useState(null);
  const [moveError, setMoveError] = useState(null);

  const setParam = (name, value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    });

  const columns = useMemo(() => boardColumns(data?.project ?? { columns: [] }), [data?.project]);

  if (loading) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;

  const { project, members, tasks } = data;
  const { canManage } = project.permissions;
  const views = Object.entries(VIEWS).filter(([key]) => key !== 'settings' || canManage);
  const view = views.some(([key]) => key === params.get('view')) ? params.get('view') : 'board';
  const showsTasks = ['board', 'list', 'timeline'].includes(view);
  const visible = tasks.filter((task) => matchesFilters(task, filters));
  const openTask = (id) => setParam('task', id);

  const handleMove = async (id, columnId, previousId, nextId) => {
    const target = columnInput(columns, columnId);
    const find = (taskId) => tasks.find((task) => task.id === taskId);
    const position = midpoint(find(previousId), find(nextId));
    setMoveError(null);
    setData((current) => ({
      ...current,
      tasks: current.tasks.map((task) =>
        task.id === id ? { ...task, ...target, position } : task,
      ),
    }));
    try {
      await moveTask(id, { ...target, beforeId: nextId });
    } catch (failure) {
      setMoveError(`The task was not moved. ${getErrorMessage(failure)}`);
    }
    // Shows the saved order, which also puts the card back after a failure.
    reload();
  };

  return (
    <>
      <PageHeader
        title={project.name}
        description={project.description}
        actions={
          canManage && (
            <Button onClick={() => setNewTaskColumn(columnOf(columns, { status: 'TODO' }))}>
              <Plus className="size-4" aria-hidden="true" />
              New task
            </Button>
          )
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <StatusBadge status={PROJECT_STATUSES[project.status]} />
        <PriorityBadge priority={project.priority} />
        <DueDate item={project} />
        <Link to={`/teams/${project.team.id}`} className="text-xs text-muted hover:text-ink">
          {project.team.name}
        </Link>
        <Link to={`/analytics?project=${projectId}`} className="text-xs text-muted hover:text-ink">
          Analytics
        </Link>
        <div className="w-full sm:ml-auto sm:w-64">
          <ProgressBar project={project} />
        </div>
      </div>

      <nav
        aria-label="Project views"
        className="mb-5 flex gap-1 overflow-x-auto border-b border-line"
      >
        {views.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setParam('view', key === 'board' ? '' : key)}
            aria-current={view === key ? 'page' : undefined}
            className={`-mb-px h-10 border-b-2 px-3 text-sm font-medium focus-visible:-outline-offset-2 ${
              view === key
                ? 'border-brand text-ink'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {showsTasks && (
        <TaskFilters filters={filters} onChange={setFilters} members={members}>
          {view === 'list' && (
            <select
              aria-label="Sort tasks"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="h-10 rounded-lg border border-line bg-surface px-3 text-sm"
            >
              <option value="dueDate">Sort by deadline</option>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          )}
          <ExportTasks
            name={`${project.name} tasks`}
            getTasks={() =>
              view === 'list' ? sortTasks(visible, sort) : inBoardOrder(visible, columns)
            }
            disabled={visible.length === 0}
          />
        </TaskFilters>
      )}
      <Alert className="mb-4">{moveError}</Alert>

      {view === 'board' && (
        <Board
          columns={columns}
          tasks={visible}
          canCreate={canManage}
          canMove={(task) => canManage || task.assigneeId === user.id}
          onOpen={openTask}
          onCreate={setNewTaskColumn}
          onMove={handleMove}
        />
      )}
      {view === 'list' &&
        (visible.length > 0 ? (
          <TaskList
            tasks={sortTasks(visible, sort)}
            renderTitle={(task) => (
              <button
                type="button"
                onClick={() => openTask(task.id)}
                className="text-left after:absolute after:inset-0"
              >
                {task.title}
              </button>
            )}
          />
        ) : (
          <p className="py-12 text-center text-sm text-muted">
            {tasks.length === 0 ? 'No tasks yet.' : 'No tasks match these filters.'}
          </p>
        ))}
      {view === 'timeline' && <Timeline tasks={visible} onOpen={openTask} />}
      {view === 'people' && <ProjectPeople project={project} members={members} onChange={reload} />}
      {view === 'activity' && <ProjectActivity projectId={projectId} />}
      {view === 'reports' && <ProjectReports project={project} />}
      {view === 'settings' && (
        <>
          <ProjectSettings project={project} onChange={reload} />
          <ColumnsCard project={project} onChange={reload} />
        </>
      )}

      {newTaskColumn && (
        <NewTaskDialog
          projectId={projectId}
          teamId={project.team.id}
          members={members}
          columns={columns}
          columnId={newTaskColumn}
          onCreated={reload}
          onClose={() => setNewTaskColumn(null)}
        />
      )}
      {params.get('task') && (
        <TaskDialog
          key={params.get('task')}
          taskId={params.get('task')}
          teamId={project.team.id}
          columns={columns}
          members={members}
          tasks={tasks}
          onChange={reload}
          onOpen={openTask}
          onClose={() => setParam('task', '')}
        />
      )}
    </>
  );
}

export default function ProjectDetail() {
  const { projectId } = useParams();
  return (
    <>
      <Link
        to="/projects"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All projects
      </Link>
      <ProjectView key={projectId} projectId={projectId} />
    </>
  );
}
