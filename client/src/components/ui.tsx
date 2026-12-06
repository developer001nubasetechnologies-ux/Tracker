import clsx from 'clsx';
import { AlertCircle, LoaderCircle, RotateCw } from 'lucide-react';
import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { hueFor, initials } from '../lib/format';
import { EmptyIllustration } from './icons';

/* --------------------------------------------------------------- Button ---- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={clsx('btn', `btn-${variant}`, `btn-${size}`, !children && 'btn-icon', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
});

export const Spinner = ({ size = 15 }: { size?: number }) => (
  <LoaderCircle className="spin" size={size} aria-hidden="true" />
);

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="kbd">{children}</kbd>;

/* ---------------------------------------------------------------- Field ---- */

type FieldProps = {
  label: string;
  error?: string[] | undefined;
  hint?: ReactNode;
  aside?: ReactNode;
  children: (props: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode;
};

/** Label + control + inline error. The control receives the a11y props it needs. */
export function Field({ label, error, hint, aside, children }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const message = error?.[0];
  const describedBy = clsx(message && errorId, hint && hintId) || undefined;

  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      {children({ id, 'aria-invalid': message ? true : undefined, 'aria-describedby': describedBy })}
      {message ? (
        <p className="field-error" id={errorId} role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          {message}
        </p>
      ) : hint ? (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div className="form-alert" role="alert">
      <AlertCircle size={16} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

/* --------------------------------------------------------------- Avatar ---- */

export function Avatar({ name, size = 30 }: { name: string; size?: number }) {
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.38, ['--h' as string]: hueFor(name) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

/* --------------------------------------------------------- State views ---- */

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="state-view">
      <EmptyIllustration />
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div className="state-actions">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  error,
  onRetry,
  retrying,
}: {
  title?: string;
  error: unknown;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <div className="state-view state-error" role="alert">
      <div className="state-icon">
        <AlertCircle size={22} />
      </div>
      <h3>{title}</h3>
      <p>{error instanceof Error ? error.message : 'Unexpected error'}</p>
      {onRetry && (
        <div className="state-actions">
          <Button onClick={onRetry} loading={retrying} icon={<RotateCw size={15} />}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

export const Skeleton = ({
  width,
  height = 12,
  className,
}: {
  width?: number | string;
  height?: number;
  className?: string;
}) => <span className={clsx('skeleton', className)} style={{ width, height }} aria-hidden="true" />;
