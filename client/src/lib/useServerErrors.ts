import { useState } from 'react';
import { isApiError, type FieldErrors } from './api';

/**
 * Turns a mutation error into what a form needs:
 * - `fieldErrors`: server validation messages per field (shown next to the inputs)
 * - `formError`: a message that is not about one field (wrong password, network…)
 * - `dismiss(field)`: hide a field's message once the user edits that field
 */
export function useServerErrors(error: unknown) {
  const [dismissed, setDismissed] = useState<{ error: unknown; fields: ReadonlySet<string> }>({
    error: null,
    fields: new Set(),
  });

  const all: FieldErrors = isApiError(error) ? error.fieldErrors : {};
  const hidden = dismissed.error === error ? dismissed.fields : new Set<string>();
  const fieldErrors: FieldErrors = Object.fromEntries(Object.entries(all).filter(([field]) => !hidden.has(field)));
  const formError = error instanceof Error && Object.keys(all).length === 0 ? error.message : null;

  const dismiss = (field: string) => {
    if (all[field] && !hidden.has(field)) setDismissed({ error, fields: new Set(hidden).add(field) });
  };

  return { fieldErrors, formError, dismiss };
}
