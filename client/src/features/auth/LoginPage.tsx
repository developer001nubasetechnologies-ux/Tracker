import { Link, getRouteApi, useRouter } from '@tanstack/react-router';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, Field, FormAlert } from '../../components/ui';
import { useServerErrors } from '../../lib/useServerErrors';
import { useLogin } from './queries';

const route = getRouteApi('/_auth/login');

export function LoginPage() {
  const { redirect } = route.useSearch();
  const router = useRouter();
  const login = useLogin();
  const [form, setForm] = useState({ email: '', password: '' });
  const { fieldErrors, formError, dismiss } = useServerErrors(login.error);

  const update = (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [field]: event.target.value });
    dismiss(field);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate(form, {
      onSuccess: () => router.history.push(redirect ?? '/issues'),
    });
  };

  return (
    <>
      <header className="auth-header">
        <h1>Welcome back</h1>
        <p>Sign in to pick up where you left off.</p>
      </header>

      {/* noValidate: the server is the source of truth for validation; its errors render next to each field. */}
      <form className="auth-form" onSubmit={submit} noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}

        <Field label="Email" error={fieldErrors.email}>
          {(props) => (
            <input
              {...props}
              className="input"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@company.com"
              value={form.email}
              onChange={update('email')}
            />
          )}
        </Field>

        <Field label="Password" error={fieldErrors.password}>
          {(props) => (
            <input
              {...props}
              className="input"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={form.password}
              onChange={update('password')}
            />
          )}
        </Field>

        <Button type="submit" variant="primary" size="lg" loading={login.isPending} className="btn-block">
          Sign in <ArrowRight size={16} />
        </Button>
      </form>

      {import.meta.env.DEV && (
        <button
          type="button"
          className="demo-hint"
          onClick={() => setForm({ email: 'demo@example.com', password: 'password123' })}
        >
          <Sparkles size={15} aria-hidden="true" />
          <span>
            Seeded demo account: <strong>demo@example.com</strong> / <strong>password123</strong>
          </span>
          <span className="demo-fill">Fill in</span>
        </button>
      )}

      <p className="auth-switch">
        New to Triage?{' '}
        <Link to="/register" search={{ redirect }}>
          Create an account
        </Link>
      </p>
    </>
  );
}
