import { Link, Outlet, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Toaster } from 'sonner';
import { Logo } from '../components/icons';
import { Button, ErrorState } from '../components/ui';
import { useTheme } from '../lib/stores';

export function RootLayout() {
  const { resolved } = useTheme();
  return (
    <>
      <Outlet />
      <Toaster theme={resolved} position="bottom-right" richColors closeButton toastOptions={{ className: 'toast' }} />
    </>
  );
}

export function NotFoundPage() {
  return (
    <div className="center-page">
      <Logo size={40} />
      <p className="eyebrow">404</p>
      <h1>This page wandered off</h1>
      <p className="muted">The link may be broken, or the page may have been removed.</p>
      <Link to="/issues" className="btn btn-primary btn-md">
        <ArrowLeft size={15} /> Back to issues
      </Link>
    </div>
  );
}

export function RootErrorPage({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="center-page">
      <ErrorState
        title="We couldn't load Triage"
        error={error}
        onRetry={() => {
          reset();
          void router.invalidate();
        }}
      />
      <Button variant="ghost" onClick={() => window.location.assign('/')}>
        Reload the app
      </Button>
    </div>
  );
}
