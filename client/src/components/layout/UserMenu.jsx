import { LogOut, Palette, Settings } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../hooks/useAuth.js';
import { setTheme, THEMES, useTheme } from '../../lib/theme.js';
import Avatar from '../ui/Avatar.jsx';

const itemClass = 'flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-canvas';

/** The native popover closes on Escape and on outside clicks. */
export default function UserMenu() {
  const { user, logout } = useAuth();
  const ref = useRef(null);
  const otherTheme = useTheme() === 'light' ? 'emerald' : 'light';
  const [failed, setFailed] = useState(false);

  const signOut = () => {
    setFailed(false);
    logout().catch(() => setFailed(true));
  };

  return (
    <>
      <button
        type="button"
        popoverTarget="user-menu"
        aria-label="Account menu"
        className="rounded-full"
      >
        <Avatar user={user} />
      </button>
      <div
        ref={ref}
        id="user-menu"
        popover="auto"
        className="fixed inset-auto top-15 right-4 m-0 w-64 rounded-xl border border-line bg-surface p-2 text-ink shadow-lg lg:right-8"
      >
        <div className="border-b border-line px-3 pt-1 pb-3">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
        <div className="pt-2">
          <Link to="/settings" className={itemClass} onClick={() => ref.current.hidePopover()}>
            <Settings className="size-4 text-muted" aria-hidden="true" />
            Settings
          </Link>
          <button type="button" onClick={() => setTheme(otherTheme)} className={itemClass}>
            <Palette className="size-4 text-muted" aria-hidden="true" />
            Use {THEMES[otherTheme].label} theme
          </button>
          <button type="button" onClick={signOut} className={itemClass}>
            <LogOut className="size-4 text-muted" aria-hidden="true" />
            Sign out
          </button>
          {failed && (
            <p role="alert" className="px-3 py-2 text-sm text-danger">
              Could not sign out. Please try again.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
