import { Outlet } from '@tanstack/react-router';
import { Logo, PriorityIcon, StatusIcon } from '../../components/icons';

/** Split screen: a living preview of the product on the left, the form on the right. */
export function AuthLayout() {
  return (
    <div className="auth">
      <section className="auth-hero" aria-hidden="true">
        <div className="hero-brand">
          <Logo size={30} />
          <span>Triage</span>
        </div>

        <div className="hero-copy">
          <h2 className="hero-title">
            Bugs, meet
            <br />
            your <em>match.</em>
          </h2>
          <p className="hero-sub">
            A calm, fast issue tracker. Capture what's broken, decide what matters, and close the loop.
          </p>
        </div>

        <div className="hero-stage">
          <div className="hero-card hero-card-1">
            <span className="hero-key">TRI-42</span>
            <span className="hero-status hero-cycle">
              <StatusIcon status="open" className="cycle-a" />
              <StatusIcon status="in_progress" className="cycle-b" />
              <StatusIcon status="closed" className="cycle-c" />
            </span>
            <span className="hero-card-title">Checkout button unresponsive on Safari</span>
            <PriorityIcon priority="high" />
          </div>
          <div className="hero-card hero-card-2">
            <span className="hero-key">TRI-38</span>
            <StatusIcon status="in_progress" />
            <span className="hero-card-title">Slow dashboard for large accounts</span>
            <PriorityIcon priority="medium" />
          </div>
          <div className="hero-card hero-card-3">
            <span className="hero-key">TRI-31</span>
            <StatusIcon status="closed" />
            <span className="hero-card-title">Webhook retries never back off</span>
            <PriorityIcon priority="low" />
          </div>
        </div>

        <ul className="hero-points">
          <li>Filters that live in the URL</li>
          <li>Instant, optimistic updates</li>
          <li>Private by default</li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <Logo size={34} />
          </div>
          <Outlet />
        </div>
      </section>
    </div>
  );
}
