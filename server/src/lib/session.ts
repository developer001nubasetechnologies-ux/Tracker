import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import { env, isProduction } from '../config/env.js';

export const SESSION_COOKIE = 'triage_session';

const maxAgeMs = env.SESSION_DAYS * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true, // not readable from JS → an XSS bug cannot steal the session
  sameSite: 'lax' as const, // not sent on cross-site POST/PATCH/DELETE → CSRF protection
  secure: isProduction, // HTTPS-only in production
  path: '/',
};

export function signSessionToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: userId,
    algorithm: 'HS256',
    expiresIn: Math.floor(maxAgeMs / 1000),
  });
}

/** Returns the user id stored in the token, or null when it is missing, forged or expired. */
export function verifySessionToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: string) {
  res.cookie(SESSION_COOKIE, signSessionToken(userId), { ...cookieOptions, maxAge: maxAgeMs });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}
