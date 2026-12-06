import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { HttpError, type FieldErrors } from '../lib/http-error.js';

export const apiNotFound: RequestHandler = (req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: `No route for ${req.method} ${req.originalUrl}` });
};

const isDuplicateKeyError = (err: unknown): err is { code: 11000; keyPattern?: Record<string, unknown> } =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;

/**
 * Single place that turns errors into JSON responses:
 *   { code: string, message: string, fieldErrors?: Record<string, string[]> }
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      code: err.code,
      message: err.message,
      ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
    });
    return;
  }

  // Schema-level validation (second line of defence behind Zod).
  if (err instanceof mongoose.Error.ValidationError) {
    const fieldErrors: FieldErrors = {};
    for (const [path, detail] of Object.entries(err.errors)) fieldErrors[path] = [detail.message];
    res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Please fix the highlighted fields', fieldErrors });
    return;
  }

  if (isDuplicateKeyError(err)) {
    const field = Object.keys(err.keyPattern ?? {}).at(-1) ?? 'value';
    const message = field === 'email' ? 'An account with this email already exists' : `That ${field} is already taken`;
    res.status(409).json({ code: 'CONFLICT', message, fieldErrors: { [field]: [message] } });
    return;
  }

  // Body parser errors (malformed JSON, payload too large…) carry their own status.
  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500 && err.expose) {
    res.status(err.status).json({
      code: err.type === 'entity.parse.failed' ? 'INVALID_JSON' : 'BAD_REQUEST',
      message: err.type === 'entity.parse.failed' ? 'Request body is not valid JSON' : err.message,
    });
    return;
  }

  console.error(err);
  res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Something went wrong on our side' });
};
