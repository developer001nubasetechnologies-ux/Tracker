/**
 * Vercel Function entry point. tools/vercel-build.mjs bundles this file (and
 * everything it imports) into .vercel/output/functions/api.func, and every
 * /api/* request is routed here. Locally, src/index.ts is used instead.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDb } from './db/connect.js';

const app = createApp();

// A warm function instance serves many requests: connect once and share it.
let connection: Promise<unknown> | undefined;

function ensureConnected() {
  connection ??= connectDb(env.MONGODB_URI).catch((error: unknown) => {
    connection = undefined; // retry on the next request instead of caching the failure
    throw error;
  });
  return connection;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await ensureConnected();
  } catch {
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ code: 'DB_UNAVAILABLE', message: 'The database is unavailable. Try again shortly.' }));
    return;
  }
  app(req, res);
}
