import { Menu } from 'lucide-react';
import { Suspense, useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import LiveProvider from '../../context/LiveContext.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useLive } from '../../hooks/useLive.js';
import { navigation } from '../../navigation.js';
import NotificationBell from '../notifications/NotificationBell.jsx';
import Toast from '../notifications/Toast.jsx';
import { Loading } from '../ui/States.jsx';
import DemoBanner from './DemoBanner.jsx';
import GlobalSearch from './GlobalSearch.jsx';
import PageBoundary from './PageBoundary.jsx';
import UserMenu from './UserMenu.jsx';
import { DesktopSidebar, MobileSidebar } from './Sidebar.jsx';

/** Keyed by person, so signing in as someone else never reuses the previous connection. */
export default function AppLayout() {
  const { user } = useAuth();
  return (
    <LiveProvider key={user.id}>
      <Layout />
    </LiveProvider>
  );
}

function Layout() {
  const { user } = useAuth();
  const { paused } = useLive();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const { pathname } = useLocation();
  const current = navigation.find(
    ({ path }) => pathname === path || (path !== '/' && pathname.startsWith(`${path}/`)),
  );

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <DesktopSidebar />
      <MobileSidebar open={menuOpen} onClose={closeMenu} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="-ml-2 grid size-10 place-items-center rounded-lg hover:bg-canvas lg:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <p className="truncate text-sm font-medium text-muted">
            {current?.label ?? (pathname === '/search' ? 'Search' : 'TaskFlow AI')}
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {paused && (
              <p role="status" className="text-xs text-muted">
                Live updates paused
              </p>
            )}
            <GlobalSearch />
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        {user.isDemo && <DemoBanner />}
        <main id="main" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <PageBoundary key={pathname}>
              <Suspense fallback={<Loading />}>
                <Outlet />
              </Suspense>
            </PageBoundary>
          </div>
        </main>
      </div>
      <Toast />
    </div>
  );
}
