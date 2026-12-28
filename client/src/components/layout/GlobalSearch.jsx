import { FolderKanban, ListChecks, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { search } from '../../api/insights.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { PROJECT_STATUSES, TASK_STATUSES } from '../../lib/work.js';
import Alert from '../ui/Alert.jsx';
import Modal from '../ui/Modal.jsx';

const MIN_LENGTH = 2;

const toOptions = ({ projects, tasks }) => [
  ...projects.map((project) => ({
    id: project.id,
    to: `/projects/${project.id}`,
    icon: FolderKanban,
    title: project.name,
    detail: `Project · ${PROJECT_STATUSES[project.status].label}`,
  })),
  ...tasks.map((task) => ({
    id: task.id,
    to: `/projects/${task.project.id}?task=${task.id}`,
    icon: ListChecks,
    title: task.title,
    detail: `${task.project.name} · ${TASK_STATUSES[task.status].label}`,
  })),
];

function SearchDialog({ onClose }) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const typed = text.trim();
  const q = useDebounced(typed, 200);
  const load = useCallback(
    async () => ({ q, options: q.length < MIN_LENGTH ? [] : toOptions(await search(q)) }),
    [q],
  );
  const { data, error } = useAsync(load);
  // Results of an earlier search are never offered, so Enter cannot open the wrong thing.
  const ready = data?.q === typed && typed.length >= MIN_LENGTH;
  const options = ready ? data.options : [];

  const open = (option) => {
    onClose();
    navigate(option.to);
  };
  const onKeyDown = (event) => {
    if (options.length === 0) return;
    if (event.key === 'ArrowDown') setActive((active + 1) % options.length);
    else if (event.key === 'ArrowUp') setActive((active - 1 + options.length) % options.length);
    else if (event.key === 'Enter') open(options[active]);
    else return;
    event.preventDefault();
  };

  return (
    <Modal title="Search" onClose={onClose}>
      <div className="relative mt-4">
        <Search
          className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted"
          aria-hidden="true"
        />
        <input
          autoFocus
          role="combobox"
          aria-label="Search projects and tasks"
          aria-expanded={options.length > 0}
          aria-controls="search-results"
          aria-activedescendant={options[active] && `result-${options[active].id}`}
          placeholder="Search projects and tasks"
          maxLength={200}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-11 w-full rounded-lg border border-line pr-3 pl-9 text-sm placeholder:text-muted"
        />
      </div>
      <Alert className="mt-3">{error}</Alert>
      <ul
        id="search-results"
        role="listbox"
        aria-label="Results"
        className="mt-3 max-h-[50dvh] overflow-y-auto"
      >
        {options.map((option, i) => (
          <li
            key={option.id}
            id={`result-${option.id}`}
            role="option"
            aria-selected={i === active}
            onMouseMove={() => setActive(i)}
            onClick={() => open(option)}
            className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${
              i === active ? 'bg-brand-soft' : ''
            }`}
          >
            <option.icon className="size-4 shrink-0 text-brand" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{option.title}</span>
              <span className="block truncate text-xs text-muted">{option.detail}</span>
            </span>
          </li>
        ))}
      </ul>
      <p role="status" className="px-3 text-sm text-muted">
        {typed.length < MIN_LENGTH && 'Type at least 2 characters.'}
        {ready && options.length === 0 && `Nothing matches “${typed}”.`}
      </p>
      <Link
        to={typed ? `/search?${new URLSearchParams({ q: typed })}` : '/search'}
        onClick={onClose}
        className="mt-3 inline-flex min-h-9 items-center px-3 text-sm font-medium text-brand hover:underline"
      >
        Search with filters, comments and files
      </Link>
    </Modal>
  );
}

export default function GlobalSearch() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className="flex h-10 items-center gap-2 rounded-lg px-2.5 text-sm text-muted hover:text-ink sm:w-56 sm:border sm:border-line sm:hover:border-muted/60"
      >
        <Search className="size-5 sm:size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Search</span>
        <kbd className="ml-auto hidden font-sans text-xs sm:inline">Ctrl K</kbd>
      </button>
      {open && <SearchDialog onClose={() => setOpen(false)} />}
    </>
  );
}
