import { useId, useState } from 'react';
import { BarChart3, ChevronRight, Code2, LayoutDashboard, Menu, Plug, Settings, Sparkles, Target, Trophy, X, type LucideIcon } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';
import NotificationBell from './notifications/NotificationBell';

type NavigationGroup = {
  section: string;
  items: { to: string; label: string; breadcrumb?: string; icon: LucideIcon }[];
};

const navigation: NavigationGroup[] = [
  { section: 'Overview', items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { section: 'Practice', items: [{ to: '/problems', label: 'Practice', icon: Code2 }] },
  { section: 'Analytics', items: [
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/coach', label: 'AI Coach', icon: Sparkles },
  ] },
  { section: 'Competitions', items: [{ to: '/contests', label: 'Competitions', icon: Trophy }] },
  { section: 'Goals', items: [{ to: '/goals', label: 'Goals', icon: Target }] },
  { section: 'Integrations', items: [
    { to: '/onboarding', label: 'Integrations', breadcrumb: 'Connected platforms', icon: Plug },
  ] },
  { section: 'Personal', items: [{ to: '/settings', label: 'Settings', icon: Settings }] },
];

export default function AppShell() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const navigationId = useId();
  const menuOpen = openForPath === pathname;
  const group = navigation.find(({ items }) => items.some(({ to }) => to === pathname));
  const page = group?.items.find(({ to }) => to === pathname);
  const pageTitle = page?.breadcrumb || page?.label;
  const initials = user?.name.trim().split(/\s+/).map((part) => part[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div className="flex min-h-screen bg-app-bg text-ink">
      <aside className="sticky top-0 hidden h-screen w-52 shrink-0 flex-col border-r border-app-border bg-app-sidebar lg:flex xl:w-60">
        <Link to="/dashboard" className="flex h-14 shrink-0 items-center border-b border-app-border px-5 text-lg font-bold tracking-tight text-accent">
          CodeONE
        </Link>
        <div className="overflow-y-auto">
          <Sidebar />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-20 border-b border-app-border bg-app-card">
          <div className="mx-auto flex min-h-14 max-w-screen-2xl items-center justify-between gap-3 px-4 sm:px-6 xl:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-4">
              <button
                type="button"
                className="rounded-md p-2 hover:bg-app-hover focus-visible:outline-accent lg:hidden"
                aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={menuOpen}
                aria-controls={navigationId}
                onClick={() => setOpenForPath(menuOpen ? null : pathname)}
              >
                {menuOpen ? <X size={19} aria-hidden /> : <Menu size={19} aria-hidden />}
              </button>
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
                <Link to="/dashboard" className="hidden text-ink-secondary hover:text-accent sm:inline">Workspace</Link>
                <ChevronRight size={14} aria-hidden className="hidden shrink-0 text-ink-muted sm:block" />
                {group && pageTitle && group.section !== pageTitle && (
                  <>
                    <Link to={group.items[0].to} className="hidden text-ink-secondary hover:text-accent md:inline">{group.section}</Link>
                    <ChevronRight size={14} aria-hidden className="hidden shrink-0 text-ink-muted md:block" />
                  </>
                )}
                <span aria-current="page" className="truncate font-semibold">{pageTitle}</span>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <NotificationBell />
              <Link to="/settings" title="Account settings" className="flex items-center gap-2 rounded-md p-1 hover:bg-app-hover">
                {user?.avatarUrl && failedAvatarUrl !== user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(user.avatarUrl || null)}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-accent-action text-xs font-semibold text-white">{initials || 'U'}</span>
                )}
                <span className="hidden max-w-36 truncate text-sm font-medium sm:block">{user?.name || 'Account'}</span>
                <span className="sr-only">Account settings</span>
              </Link>
            </div>
          </div>

          <div id={navigationId} hidden={!menuOpen} className="max-h-[70vh] overflow-y-auto border-t border-app-border bg-app-sidebar lg:hidden">
            <Sidebar onNavigate={() => setOpenForPath(null)} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 py-6 sm:px-6 xl:px-8 xl:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main navigation" className="grid grid-cols-2 gap-x-3 gap-y-4 px-3 py-5 sm:grid-cols-3 lg:grid-cols-1">
      {navigation.map(({ section, items }) => (
        <div key={section}>
          <p className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-ink-muted">{section}</p>
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onNavigate}
              className={({ isActive }) => cn(
                'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm focus-visible:outline-accent',
                isActive ? 'bg-accent-action font-medium text-white' : 'text-ink-secondary hover:bg-app-card hover:text-ink',
              )}
            >
              <Icon aria-hidden className="h-4 w-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
