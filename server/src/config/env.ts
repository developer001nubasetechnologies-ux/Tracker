import { config } from 'dotenv';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

// Loads server/.env when present. Real environment variables always win.
config({ quiet: true });

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

const envSchema = z.object({
  // Vercel sets VERCEL=1, so deployments run as production (Secure cookie, trusted
  // proxy) even when NODE_ENV isn't set.
  NODE_ENV: z.enum(['development', 'test', 'production']).default(process.env.VERCEL ? 'production' : 'development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string({ error: 'MONGODB_URI is required' }).min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string({ error: 'JWT_SECRET is required' }).min(32, 'JWT_SECRET must be at least 32 characters'),
  SESSION_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  CLIENT_ORIGIN: z.preprocess(emptyToUndefined, z.url().optional()),
});

const parsed = envSchema.safeParse(process.env);

/** What's wrong with the environment, by variable name (never values). Empty when it's valid. */
export const envProblems = parsed.success
  ? []
  : parsed.error.issues.map(({ path, message }) => {
      const name = String(path[0]);
      return message.includes(name) ? message : `${name}: ${message}`;
    });

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  console.error(z.prettifyError(parsed.error));
  console.error(
    "Locally: copy server/.env.example to server/.env. On a host: set them in the project's environment variables.",
  );
  // A server process stops here. On Vercel, exiting would only turn every request into
  // a bare 500, so the function keeps running and src/app.ts reports envProblems instead.
  if (!process.env.VERCEL) process.exit(1);
}

export const env = parsed.success
  ? parsed.data
  : // Placeholders so modules can load; src/app.ts serves no routes while envProblems is non-empty.
    envSchema.parse({ MONGODB_URI: 'mongodb://not-configured', JWT_SECRET: randomBytes(32).toString('hex') });

export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
