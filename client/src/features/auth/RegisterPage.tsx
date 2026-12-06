import { Link, getRouteApi, useRouter } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button, Field, FormAlert } from '../../components/ui';
import { useServerErrors } from '../../lib/useServerErrors';
import { useRegister } from './queries';

const route = getRouteApi('/_auth/register');

export function RegisterPage() {
  const { redirect } = route.useSearch();
  const router = useRouter();
  const register = useRegister();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const { fieldErrors, formError, dismiss } = useServerErrors(register.error);

  const update = (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [field]: event.target.value });
    dismiss(field);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    register.mutate(form, {
      onSuccess: (user) => {
        toast.success(`Welcome to Triage, ${user.name.split(' ')[0]}!`);
        router.history.push(redirect ?? '/issues');
      },
    });
  };

  return (
    <>
      <header className="auth-header">
        <h1>Create your account</h1>
        <p>Start tracking issues in under a minute.</p>
      </header>

      <form className="auth-form" onSubmit={submit} noValidate>
        {formError && <FormAlert>{formError}</FormAlert>}

        <Field label="Name" error={fieldErrors.name}>
          {(props) => (
            <input
              {...props}
              className="input"
              autoComplete="name"
              autoFocus
              placeholder="Ada Lovelace"
              value={form.name}
              onChange={update('name')}
            />
          )}
        </Field>

        <Field label="Email" error={fieldErrors.email}>
          {(props) => (
            <input
              {...props}
              className="input"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={update('email')}
            />
          )}
        </Field>

        <Field label="Password" error={fieldErrors.password} hint="At least 8 characters.">
          {(props) => (
            <input
              {...props}
              className="input"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.password}
              onChange={update('password')}
            />
          )}
        </Field>

        <Button type="submit" variant="primary" size="lg" loading={register.isPending} className="btn-block">
          Create account <ArrowRight size={16} />
        </Button>
      </form>

      <p className="auth-switch">
        Already have an account?{' '}
        <Link to="/login" search={{ redirect }}>
          Sign in
        </Link>
      </p>
    </>
  );
}
