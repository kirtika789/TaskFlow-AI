import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router';
import { navigation } from '../../navigation.js';

function Brand() {
  return (
    <span className="flex items-center gap-2.5 text-[15px] font-semibold text-white">
      <img src="/favicon.svg" alt="" className="size-8" />
      TaskFlow AI
    </span>
  );
}

function NavItems({ onNavigate }) {
  return (
    <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2">
      <ul className="space-y-1">
        {navigation.map(({ path, label, icon: Icon }) => (
          <li key={path}>
            <NavLink
              to={path}
              end={path === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors focus-visible:outline-white ${
                  isActive
                    ? 'bg-sidebar-raised font-medium text-white'
                    : 'text-sidebar-text hover:bg-sidebar-raised/60 hover:text-white'
                }`
              }
            >
              <Icon className="size-[18px] shrink-0" aria-hidden="true" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function DesktopSidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-sidebar lg:flex">
      <div className="flex h-16 items-center px-5">
        <Brand />
      </div>
      <NavItems />
    </aside>
  );
}

/** A native modal dialog provides focus trapping, Escape to close and an inert background. */
export function MobileSidebar({ open, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label="Navigation menu"
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-sidebar p-0 backdrop:bg-ink/50 lg:hidden"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-16 shrink-0 items-center justify-between pr-3 pl-5">
          <Brand />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="grid size-10 place-items-center rounded-lg text-sidebar-text hover:bg-sidebar-raised hover:text-white focus-visible:outline-white"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <NavItems onNavigate={onClose} />
      </div>
    </dialog>
  );
}
