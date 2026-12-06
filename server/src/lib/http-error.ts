export type FieldErrors = Record<string, string[]>;

/**
 * An error that maps 1:1 to an HTTP response. Thrown from route handlers and
 * turned into JSON by the error middleware:
 *   { code, message, fieldErrors? }
 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: FieldErrors;

  constructor(status: number, message: string, code: string, fieldErrors?: FieldErrors) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export const unauthorized = (message = 'You need to be signed in to do that') =>
  new HttpError(401, message, 'UNAUTHORIZED');

export const notFound = (what = 'Resource') => new HttpError(404, `${what} not found`, 'NOT_FOUND');
