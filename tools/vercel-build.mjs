#!/usr/bin/env node
/**
 * Builds the app for Vercel using the Build Output API (.vercel/output):
 *
 *   static/              the React app (client/dist)
 *   functions/api.func/  the Express API, bundled into one ESM file by esbuild
 *   config.json          routing: /api/* → the function, everything else → the SPA
 *
 * Vercel deploys this folder as-is, so it never compiles the server's TypeScript
 * itself, and the SPA and API share one origin (the session cookie stays first-party).
 *
 *   npm run build:vercel
 */
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.vercel', 'output');
const FUNCTION_DIR = join(OUT, 'functions', 'api.func');
const NODE_RUNTIME = 'nodejs22.x';

const writeJson = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

rmSync(OUT, { recursive: true, force: true });

// 1. The SPA (type-checks, then Vite build).
execSync('npm run build -w client', { cwd: ROOT, stdio: 'inherit' });
cpSync(join(ROOT, 'client', 'dist'), join(OUT, 'static'), { recursive: true });

// 2. The API as a single self-contained ESM file.
mkdirSync(FUNCTION_DIR, { recursive: true });
await build({
  entryPoints: [join(ROOT, 'server', 'src', 'vercel.ts')],
  outfile: join(FUNCTION_DIR, 'index.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: 'linked',
  legalComments: 'none',
  banner: {
    js: [
      // Bundled CommonJS packages (express, mongoose…) still call require() for Node built-ins.
      "import { createRequire as __createRequire } from 'node:module';",
      'const require = __createRequire(import.meta.url);',
      // Production behaviour (Secure cookie, trusted proxy) regardless of project settings.
      "process.env.NODE_ENV ||= 'production';",
    ].join('\n'),
  },
  // Optional MongoDB driver add-ons (Kerberos, compression, client-side encryption…)
  // that this app doesn't use; the driver loads them lazily inside try/catch.
  external: [
    'kerberos',
    'snappy',
    '@mongodb-js/zstd',
    'mongodb-client-encryption',
    '@aws-sdk/credential-providers',
    'gcp-metadata',
    'socks',
    'aws4',
  ],
  logLevel: 'warning',
});

writeJson(join(FUNCTION_DIR, '.vc-config.json'), {
  runtime: NODE_RUNTIME,
  handler: 'index.mjs',
  launcherType: 'Nodejs',
  // Express parses requests itself (and Express 5's req.query is a getter).
  shouldAddHelpers: false,
});

// 3. Routing.
writeJson(join(OUT, 'config.json'), {
  version: 3,
  routes: [
    // Vite's hashed assets never change.
    {
      src: '^/assets/(.*)$',
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
      continue: true,
    },
    { src: '^/api(?:/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    // Client-side routes (/issues, /issues/:id…) all load the SPA.
    { src: '^/(.*)$', dest: '/index.html' },
  ],
});

const size = (statSync(join(FUNCTION_DIR, 'index.mjs')).size / 1024 / 1024).toFixed(1);
console.log(`\n.vercel/output ready: static app + api function (${size} MB, ${NODE_RUNTIME})`);
