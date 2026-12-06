import { z } from 'zod';
import { HttpError, type FieldErrors } from './http-error.js';

/**
 * Parses `data` with a Zod schema. On failure throws a 400 HttpError whose
 * `fieldErrors` map each field to its messages, e.g. { title: ['Title is required'] }.
 * Unknown keys are stripped (z.object default), so clients cannot mass-assign
 * fields such as `owner`.
 */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const { formErrors, fieldErrors } = z.flattenError(result.error);
  throw new HttpError(
    400,
    formErrors[0] ?? 'Please fix the highlighted fields',
    'VALIDATION_ERROR',
    fieldErrors as FieldErrors,
  );
}

const OBJECT_ID = /^[a-f\d]{24}$/i;

/** True only for 24-char hex strings (mongoose.isValidObjectId also accepts any 12-char string). */
export const isObjectId = (value: unknown): value is string => typeof value === 'string' && OBJECT_ID.test(value);
