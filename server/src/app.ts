/**
 * The deployed app: entry point of the `server` service on Vercel (see vercel.json).
 * Vercel runs this default-exported Express app as a function, and every /api/*
 * request reaches it with its full path (/api/issues stays /api/issues).
 * Locally, src/index.ts starts a normal server instead; both build on createApp().
 */
import express from 'express';
import { createApp } from './create-app.js';
import { env, envProblems } from './config/env.js';
import { connectDb } from './db/connect.js';

// A warm function instance serves many requests: connect once and share it.
let connection: Promise<unknown> | undefined;

function ensureConnected() {
  connection ??= connectDb(env.MONGODB_URI).catch((error: unknown) => {
    connection = undefined; // retry on the next request instead of caching the failure
    throw error;
  });
  return connection;
}

const app = express();
app.disable('x-powered-by');

if (envProblems.length > 0) {
  // Missing or invalid environment variables: say which ones (names only, never values)
  // so the error screen is actionable, rather than crashing into a bare 500.
  app.use((_req, res) => {
    res.status(500).json({
      code: 'SERVER_MISCONFIGURED',
      message: `The server isn't configured: ${envProblems.join('; ')}. Set the environment variables in Vercel, then redeploy.`,
    });
  });
} else {
  // Requests wait for the database; if it can't be reached, answer 503 instead of hanging.
  app.use(async (_req, res, next) => {
    try {
      await ensureConnected();
    } catch {
      res.status(503).json({ code: 'DB_UNAVAILABLE', message: 'The database is unavailable. Try again shortly.' });
      return;
    }
    next();
  });

  app.use(createApp());
}

export default app;
