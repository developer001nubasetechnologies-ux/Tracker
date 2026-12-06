import clsx from 'clsx';
import { useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { PriorityIcon, StatusIcon } from '../../components/icons';
import { Button, Field, FormAlert, Kbd } from '../../components/ui';
import { modKey } from '../../lib/hooks';
import { useServerErrors } from '../../lib/useServerErrors';
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  LIMITS,
  PRIORITY_LABEL,
  STATUS_LABEL,
  type IssueInput,
} from '../../lib/types';

type IssueFormProps = {
  initial: IssueInput;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (values: IssueInput) => void;
  onCancel: () => void;
};

const STATUS_HINT = { open: 'Not started', in_progress: 'Someone is on it', closed: 'Done or won’t do' } as const;
const PRIORITY_HINT = { high: 'Drop everything', medium: 'Soon', low: 'Whenever' } as const;

/**
 * Shared by "new" and "edit". Validation lives on the server (Zod); its 400
 * field errors are rendered under each field and cleared as the user edits it.
 */
export function IssueForm({ initial, submitLabel, pending, error, onSubmit, onCancel }: IssueFormProps) {
  const [values, setValues] = useState<IssueInput>(initial);
  const { fieldErrors, formError, dismiss } = useServerErrors(error);

  const set = <K extends keyof IssueInput>(key: K, value: IssueInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    dismiss(key);
  };

  const text = (key: 'title' | 'description') => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    set(key, event.target.value);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
  };

  // ⌘/Ctrl + Enter submits from anywhere in the form.
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      onSubmit(values);
    }
  };

  return (
    <form className="issue-form" onSubmit={submit} onKeyDown={onKeyDown} noValidate>
      {formError && <FormAlert>{formError}</FormAlert>}

      <Field
        label="Title"
        error={fieldErrors.title}
        aside={<Counter value={values.title.length} max={LIMITS.titleMax} />}
      >
        {(props) => (
          <input
            {...props}
            className="input input-lg"
            placeholder="What's wrong, or what needs doing?"
            autoFocus
            value={values.title}
            onChange={text('title')}
          />
        )}
      </Field>

      <Field
        label="Description"
        error={fieldErrors.description}
        hint="Steps to reproduce, what you expected, what happened instead."
        aside={<Counter value={values.description.length} max={LIMITS.descriptionMax} />}
      >
        {(props) => (
          <textarea
            {...props}
            className="input textarea"
            rows={7}
            placeholder="Add more detail…"
            value={values.description}
            onChange={text('description')}
          />
        )}
      </Field>

      <div className="form-row">
        <ChoiceGroup
          legend="Status"
          name="status"
          error={fieldErrors.status}
          options={ISSUE_STATUSES.map((status) => ({
            value: status,
            label: STATUS_LABEL[status],
            hint: STATUS_HINT[status],
            icon: <StatusIcon status={status} />,
          }))}
          value={values.status}
          onChange={(value) => set('status', value)}
        />
        <ChoiceGroup
          legend="Priority"
          name="priority"
          error={fieldErrors.priority}
          options={ISSUE_PRIORITIES.map((priority) => ({
            value: priority,
            label: PRIORITY_LABEL[priority],
            hint: PRIORITY_HINT[priority],
            icon: <PriorityIcon priority={priority} />,
          }))}
          value={values.priority}
          onChange={(value) => set('priority', value)}
        />
      </div>

      <div className="form-actions">
        <span className="form-shortcut">
          <Kbd>{modKey}</Kbd> + <Kbd>Enter</Kbd> to save
        </span>
        <Button variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

function Counter({ value, max }: { value: number; max: number }) {
  if (value < max * 0.7) return null;
  return (
    <span className="counter" data-over={value > max || undefined} aria-live="polite">
      {value}/{max}
    </span>
  );
}

type Choice<T extends string> = { value: T; label: string; hint: string; icon: React.ReactNode };

function ChoiceGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  error,
}: {
  legend: string;
  name: string;
  options: Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  error?: string[];
}) {
  const errorId = `${name}-error`;
  return (
    <fieldset className="choice-group" aria-describedby={error ? errorId : undefined}>
      <legend className="field-label">{legend}</legend>
      <div className="choices">
        {options.map((option) => (
          <label key={option.value} className={clsx('choice', value === option.value && 'is-checked')}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className="choice-icon">{option.icon}</span>
            <span className="choice-text">
              <span className="choice-label">{option.label}</span>
              <span className="choice-hint">{option.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {error?.[0] && (
        <p className="field-error" id={errorId} role="alert">
          {error[0]}
        </p>
      )}
    </fieldset>
  );
}
