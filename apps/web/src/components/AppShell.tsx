import { Link, NavLink, Outlet } from 'react-router-dom';
import { ChatPanel } from '@/features/chat/ChatPanel';
import { UserSwitcher } from '@/features/session/UserSwitcher';
import { useMe, usePublicConfig } from '@/features/session/useSession';

export function AppShell() {
  const { data } = usePublicConfig();
  const isAdmin = useMe().data?.isAdmin ?? false;
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <Link to="/projects" className="text-lg font-semibold text-accent">
          {data?.org.shortName ?? 'Planner'} Planner
        </Link>
        <nav aria-label="Main" className="flex gap-4 text-sm">
          {[
            ['/projects', 'Projects'],
            ['/team', 'Team'],
            ['/calendar', 'Calendar'],
            ...(isAdmin ? [['/admin', 'Admin']] : []),
          ].map(([to, label]) => (
            <NavLink
              key={to}
              to={to!}
              className={({ isActive }) =>
                isActive ? 'font-semibold text-accent' : 'text-slate-700'
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          {data?.features.chatbot && <ChatPanel />}
          <UserSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-screen-2xl px-6 py-6">
        <Outlet />
      </main>
    </div>
  );
}
