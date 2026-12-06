import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { Menu, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo } from '../components/icons';
import { useHotkey } from '../lib/hooks';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setDrawerOpen(false), [pathname]);

  useHotkey('c', () => void navigate({ to: '/issues/new' }));

  return (
    <div className="app" data-drawer={drawerOpen || undefined}>
      <Sidebar />
      <button className="drawer-backdrop" aria-label="Close menu" onClick={() => setDrawerOpen(false)} />

      <div className="main">
        <header className="topbar">
          <button
            className="btn btn-ghost btn-md btn-icon"
            aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setDrawerOpen((open) => !open)}
          >
            {drawerOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <Link to="/issues" className="brand">
            <Logo size={24} />
            <span className="brand-name">Triage</span>
          </Link>
          <Link to="/issues/new" className="btn btn-accent btn-sm" aria-label="New issue">
            <Plus size={15} /> New
          </Link>
        </header>

        <main className="page" id="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
