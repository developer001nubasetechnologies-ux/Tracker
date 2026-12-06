import type { SVGProps } from 'react';
import type { IssuePriority, IssueStatus } from '../lib/types';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/** Open = ring, In progress = half-filled ring, Closed = filled check. */
export function StatusIcon({ status, size = 16, ...props }: IconProps & { status: IssueStatus }) {
  const color = `var(--status-${status === 'in_progress' ? 'progress' : status})`;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      {status === 'closed' ? (
        <>
          <circle cx="8" cy="8" r="7" fill={color} />
          <path
            d="m5 8.2 2 2 4-4.2"
            stroke="var(--on-status)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6.1" stroke={color} strokeWidth="1.8" />
          {status === 'in_progress' && <path d="M8 4.4a3.6 3.6 0 0 1 0 7.2Z" fill={color} />}
        </>
      )}
    </svg>
  );
}

/** Signal bars: 1 (low), 2 (medium), 3 (high, tinted). */
export function PriorityIcon({ priority, size = 16, ...props }: IconProps & { priority: IssuePriority }) {
  const level = priority === 'high' ? 3 : priority === 'medium' ? 2 : 1;
  const color = priority === 'high' ? 'var(--prio-high)' : 'currentColor';
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" {...props}>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={1.5 + i * 4.75}
          y={11 - i * 3.5}
          width="3.4"
          height={3.5 + i * 3.5}
          rx="1"
          fill={i < level ? color : 'currentColor'}
          opacity={i < level ? 1 : 0.22}
        />
      ))}
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo-mark">
      <rect width="32" height="32" rx="9" fill="var(--logo-bg)" />
      <circle
        cx="16"
        cy="16"
        r="8.5"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="3"
        strokeDasharray="17.8 8.9"
        strokeLinecap="round"
        transform="rotate(-90 16 16)"
      />
      <circle cx="16" cy="16" r="3.2" fill="var(--lime)" />
    </svg>
  );
}

/** Calm "nothing here" illustration for empty states. */
export function EmptyIllustration() {
  return (
    <svg width="148" height="104" viewBox="0 0 148 104" fill="none" aria-hidden="true" className="empty-art">
      <rect x="26" y="20" width="96" height="70" rx="12" fill="var(--surface)" stroke="var(--border-strong)" />
      <rect x="18" y="12" width="96" height="70" rx="12" fill="var(--surface)" stroke="var(--border-strong)" />
      <rect x="10" y="4" width="96" height="70" rx="12" fill="var(--surface)" stroke="var(--border-strong)" />
      <circle cx="28" cy="24" r="6" stroke="var(--status-open)" strokeWidth="2" />
      <rect x="40" y="20" width="48" height="8" rx="4" fill="var(--surface-sunken)" />
      <circle cx="28" cy="44" r="6" stroke="var(--status-progress)" strokeWidth="2" />
      <rect x="40" y="40" width="36" height="8" rx="4" fill="var(--surface-sunken)" />
      <circle cx="28" cy="62" r="6" fill="var(--status-closed)" />
      <rect x="40" y="58" width="42" height="8" rx="4" fill="var(--surface-sunken)" />
      <circle cx="118" cy="78" r="17" fill="var(--bg)" stroke="var(--accent)" strokeWidth="3" />
      <path d="m130 90 10 10" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
      <path d="M111 78h14" stroke="var(--ink-3)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
