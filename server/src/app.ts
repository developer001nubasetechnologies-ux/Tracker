import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, isProduction } from './config/env.js';
import { requireAuth } from './middleware/auth.js';
import { apiNotFound, errorHandler } from './middleware/error.js';
import { authRouter } from './routes/auth.routes.js';
import { issuesRouter } from './routes/issues.routes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  if (isProduction) app.set('trust proxy', 1); // correct client IPs for rate limiting behind a proxy

  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Only needed when the SPA lives on another origin; in dev Vite proxies /api.
  if (env.CLIENT_ORIGIN) app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/issues', requireAuth, issuesRouter);
  app.use('/api', apiNotFound);

  // In production the API also serves the built React app (one origin, no CORS).
  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (isProduction && existsSync(clientDist)) {
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
