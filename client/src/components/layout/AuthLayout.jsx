import { Outlet } from 'react-router';

export default function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[2fr_3fr]">
      <aside className="hidden flex-col justify-between border-r border-line bg-brand-soft p-10 lg:flex">
        <span className="flex items-center gap-2.5 font-semibold">
          <img src="/favicon.svg" alt="" className="size-8" />
          TaskFlow AI
        </span>
        <p className="max-w-sm text-3xl leading-snug font-semibold tracking-tight text-balance">
          Plan the work, share it with your team, and see what needs doing next.
        </p>
        <span className="text-sm text-muted">Project management for small teams</span>
      </aside>
      <main className="flex flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-sm">
          <span className="mb-8 flex items-center gap-2.5 font-semibold lg:hidden">
            <img src="/favicon.svg" alt="" className="size-8" />
            TaskFlow AI
          </span>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
