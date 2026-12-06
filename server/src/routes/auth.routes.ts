import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env, isTest } from '../config/env.js';
import { HttpError } from '../lib/http-error.js';
import { clearSessionCookie, setSessionCookie } from '../lib/session.js';
import { parse } from '../lib/validate.js';
import { currentUserId, requireAuth } from '../middleware/auth.js';
import { UserModel, toPublicUser } from '../models/user.model.js';
import { loginSchema, registerSchema } from '../schemas/auth.schema.js';

export const authRouter = Router();

/**
 * Slows down password guessing: 30 failed attempts per 15 minutes per IP.
 * Successful sign-ins/registrations don't count, so a shared office IP isn't locked out.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  handler: (_req, res) => {
    res.status(429).json({
      code: 'RATE_LIMITED',
      message: 'Too many attempts. Please wait a few minutes and try again.',
    });
  },
});

/**
 * Compared against when the email does not exist, so a login for an unknown
 * email takes as long as one with a wrong password (no user enumeration by timing).
 */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', env.BCRYPT_ROUNDS);

authRouter.post('/register', authLimiter, async (req, res) => {
  const input = parse(registerSchema, req.body ?? {});

  if (await UserModel.exists({ email: input.email })) {
    throw new HttpError(409, 'An account with this email already exists', 'EMAIL_TAKEN', {
      email: ['An account with this email already exists'],
    });
  }

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  const user = await UserModel.create({ name: input.name, email: input.email, passwordHash });

  setSessionCookie(res, user.id);
  res.status(201).json({ user: toPublicUser(user) });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const input = parse(loginSchema, req.body ?? {});

  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !passwordMatches) {
    throw new HttpError(401, 'Incorrect email or password', 'INVALID_CREDENTIALS');
  }

  setSessionCookie(res, user.id);
  res.json({ user: toPublicUser(user) });
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await UserModel.findById(currentUserId(req)).lean();
  if (!user) {
    // Token is valid but the account is gone: treat as signed out.
    clearSessionCookie(res);
    throw new HttpError(401, 'Your session has ended. Please sign in again.', 'UNAUTHORIZED');
  }
  res.json({ user: toPublicUser(user) });
});
