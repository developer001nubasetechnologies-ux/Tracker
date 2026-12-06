import type { Request, RequestHandler } from 'express';
import { unauthorized } from '../lib/http-error.js';
import { SESSION_COOKIE, verifySessionToken } from '../lib/session.js';
import { isObjectId } from '../lib/validate.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/** Rejects the request with 401 unless it carries a valid session cookie. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  const userId = typeof token === 'string' ? verifySessionToken(token) : null;

  if (!userId || !isObjectId(userId)) return next(unauthorized());

  req.userId = userId;
  next();
};

/** The signed-in user's id. Only call inside routes mounted behind requireAuth. */
export function currentUserId(req: Request): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}
