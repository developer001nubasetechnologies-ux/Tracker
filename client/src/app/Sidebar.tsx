import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useRouteContext } from '@tanstack/react-router';
import clsx from 'clsx';
import { FlaskConical, Inbox, LogOut, Monitor, Moon, Plus, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { Logo, PriorityIcon, StatusIcon } from '../components/icons';
import { Avatar, Kbd } from '../components/ui';
import { useLogout } from '../features/auth/queries';
import { issueStatsQuery } from '../features/issues/queries';
import { useChaosMode, useTheme, type ThemePreference } from '../lib/stores';
import { ISSUE_PRIORITIES, ISSUE_STATUSES, PRIORITY_LABEL, STATUS_LABEL } from '../lib/types';

/** Views are "active" only when the whole search matches (TanStack's default is a partial match). */
const EXACT_MATCH = { exact: true } as const;

export function Sidebar() {
  const { user } = useRouteContext({ from: '/_app' });
  const navigate = useNavigate();
  const logout = useLogout();
  const stats = useQuery(issueStatsQuery());

  const location = useLocation();
  const onIssues = location.pathname === '/issues';
  const search = location.search as { status?: string; priority?: string; q?: string };
  const isActive = (status?: string, priority?: string) =>
    onIssues && search.status === status && search.priority === priority && !search.q;

  const signOut = () =>
    logout.mutate(undefined, {
      onSettled: async () => {
        await navigate({ to: '/login' });
        toast('Signed out. See you soon!');
      },
    });

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <Link to="/issues" activeOptions={EXACT_MATCH} className="brand sidebar-brand">
        <Logo size={28} />
        <span className="brand-name">Triage</span>
      </Link>

      <Link to="/issues/new" className="btn btn-accent btn-md new-issue-btn">
        <Plus size={16} />
        New issue
        <Kbd>C</Kbd>
      </Link>

      <nav className="nav">
        <div className="nav-section">
          <p className="nav-heading">Views</p>
          <Link to="/issues" activeOptions={EXACT_MATCH} search={{}} className="nav-link" data-active={isActive()}>
            <Inbox size={16} className="nav-icon" />
            All issues
            <span className="nav-count">{stats.data?.total ?? ''}</span>
          </Link>
          {ISSUE_STATUSES.map((status) => (
            <Link
              key={status}
              to="/issues"
              activeOptions={EXACT_MATCH}
              search={{ status }}
              className="nav-link"
              data-active={isActive(status)}
            >
              <StatusIcon status={status} className="nav-icon" />
              {STATUS_LABEL[status]}
              <span className="nav-count">{stats.data?.byStatus[status] ?? ''}</span>
            </Link>
          ))}
        </div>

        <div className="nav-section">
          <p className="nav-heading">Open by priority</p>
          {ISSUE_PRIORITIES.map((priority) => (
            <Link
              key={priority}
              to="/issues"
              activeOptions={EXACT_MATCH}
              search={{ status: 'open', priority }}
              className="nav-link"
              data-active={isActive('open', priority)}
            >
              <PriorityIcon priority={priority} className="nav-icon" />
              {PRIORITY_LABEL[priority]}
              <span className="nav-count">{stats.data?.openByPriority[priority] ?? ''}</span>
            </Link>
          ))}
        </div>
      </nav>

      <div className="sidebar-footer">
        {import.meta.env.DEV && <ChaosToggle />}
        <ThemeSwitch />
        <div className="user-card">
          <Avatar name={user.name} size={32} />
          <div className="user-meta">
            <span className="user-name">{user.name}</span>
            <span className="user-email" title={user.email}>
              {user.email}
            </span>
          </div>
          <button
            className="btn btn-ghost btn-sm btn-icon"
            onClick={signOut}
            disabled={logout.isPending}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}

const THEMES: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

function ThemeSwitch() {
  const { preference, setPreference } = useTheme();
  return (
    <div className="theme-switch" role="radiogroup" aria-label="Theme">
      {THEMES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          role="radio"
          aria-checked={preference === value}
          className={clsx('theme-option', preference === value && 'is-active')}
          onClick={() => setPreference(value)}
          title={`${label} theme`}
        >
          <Icon size={14} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

function ChaosToggle() {
  const [on, setOn] = useChaosMode();
  return (
    <label className="chaos-toggle" title="Development only: quick status changes fail so you can see the rollback">
      <FlaskConical size={14} aria-hidden="true" />
      <span>Simulate failures</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => setOn(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}
