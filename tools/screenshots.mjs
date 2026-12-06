#!/usr/bin/env node
/**
 * Captures every screen of the app (plus the API test run) into docs/screenshots/
 * and bundles them into screenshots.zip.
 *
 * Prerequisites: the dev servers are running (`npm run dev`) against a seeded
 * database (`npm run seed`), and Edge or Chrome is installed (playwright-core
 * drives the installed browser, nothing is downloaded).
 *
 *   npm run screenshots                  # everything
 *   npm run screenshots -- --skip-tests  # app screens only
 *
 * Env: BASE_URL (default http://localhost:5173), PW_CHANNEL (msedge | chrome).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'docs', 'screenshots');
const ZIP_PATH = join(ROOT, 'screenshots.zip');
const BASE_URL = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const DEMO = { email: 'demo@example.com', password: 'password123' };
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

const skipTests = process.argv.includes('--skip-tests');
const captured = [];

/* ----------------------------------------------------------- helpers ---- */

async function launch() {
  const channels = process.env.PW_CHANNEL ? [process.env.PW_CHANNEL] : ['msedge', 'chrome'];
  for (const channel of channels) {
    try {
      return await chromium.launch({ channel });
    } catch {
      /* try the next installed browser */
    }
  }
  throw new Error(`Could not launch ${channels.join(' or ')}. Install one, or set PW_CHANNEL.`);
}

async function newContext(browser, { theme = 'light', viewport = DESKTOP, scale = 1 } = {}) {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    viewport,
    deviceScaleFactor: scale,
    colorScheme: theme,
    reducedMotion: 'reduce',
    isMobile: viewport.width < 768,
    hasTouch: viewport.width < 768,
  });
  await context.addInitScript((pref) => {
    localStorage.setItem('triage-theme', pref);
    // Keep dev-only tooling (TanStack Query devtools button) out of the pictures.
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = '.tsqd-parent-container { display: none !important; }';
      document.head.append(style);
    });
  }, theme);
  return context;
}

/** Signs in once (the API rate-limits auth routes) and reuses the session cookie in every context. */
let sessionCookies;
async function signIn(context) {
  if (!sessionCookies) {
    const response = await context.request.post('/api/auth/login', { data: DEMO });
    if (!response.ok()) {
      const hint = response.status() === 429 ? 'Rate-limited; wait a few minutes.' : 'Did you run `npm run seed`?';
      throw new Error(`Demo login failed (${response.status()}). ${hint}`);
    }
    sessionCookies = (await context.storageState()).cookies;
    return;
  }
  await context.addCookies(sessionCookies);
}

/** Lets fonts, queries and transitions settle before a capture. */
async function settle(page, ms = 350) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

async function shot(page, name, note, { fullPage = false } = {}) {
  const file = `${String(captured.length + 1).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: join(OUT_DIR, file), fullPage });
  captured.push({ file, note });
  console.log(`  ✓ ${file.padEnd(34)} ${note}`);
}

const isListRequest = (url) => url.pathname === '/api/issues';
const isStatsRequest = (url) => url.pathname === '/api/issues/stats';

async function allIssues(context) {
  const items = [];
  for (let page = 1; ; page++) {
    const body = await (await context.request.get(`/api/issues?page=${page}`)).json();
    items.push(...body.items);
    if (page >= body.totalPages) return items;
  }
}

/* ----------------------------------------------------------- screens ---- */

async function authScreens(browser) {
  const context = await newContext(browser);
  const page = await context.newPage();

  await page.goto('/login');
  await settle(page);
  await shot(page, 'login', 'Sign-in page');

  await page.getByLabel('Email').fill(DEMO.email);
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByText('Incorrect email or password').waitFor();
  await settle(page);
  await shot(page, 'login-error', 'Wrong password → 401 shown as a form error');

  await page.goto('/register');
  await settle(page);
  await page.getByLabel('Name').fill('A');
  await page.getByLabel('Email').fill('not-an-email');
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.locator('.field-error').first().waitFor();
  await settle(page);
  await shot(page, 'register-validation', 'Zod field errors from the API, shown next to each field');

  await context.close();
}

async function listScreens(browser) {
  const context = await newContext(browser);
  await signIn(context);
  const page = await context.newPage();

  await page.goto('/issues');
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  await shot(page, 'issues-list', 'Issue list: stats strip, filters, TanStack Table, server pagination');

  await page.goto('/issues?status=open&priority=high');
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  await shot(page, 'issues-filtered', 'Status + priority filters live in the URL');

  await page.goto('/issues?page=2');
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  await shot(page, 'issues-page-2', 'Page 2 of the server-paginated list (10 per page)');

  await page.goto('/issues?q=no-such-issue-xyz');
  await page.getByText('No issues match these filters').waitFor();
  await settle(page);
  await shot(page, 'issues-no-match', 'Empty state for filters with no results');

  // Quick status change, optimistic, with an Undo toast.
  await page.goto('/issues');
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  // Plain CSS locator: an open Radix menu hides the rest of the page from role queries.
  const firstStatus = page.locator('.issue-table tbody tr').first().locator('button[aria-label^="Status:"]');
  const current = (await firstStatus.getAttribute('aria-label')).match(/^Status: ([^.]+)\./)[1];
  const target = current === 'In progress' ? 'Closed' : 'In progress';
  await firstStatus.click();
  await page.getByRole('menu').waitFor();
  await settle(page, 200);
  await shot(page, 'status-menu', 'Quick status change from the list');

  await page.getByRole('menuitemradio', { name: target }).click();
  const undo = page.getByRole('button', { name: 'Undo' });
  await undo.waitFor();
  await settle(page);
  await shot(page, 'status-changed-undo', `Optimistic update applied (${current} → ${target}) with Undo`);
  await undo.click();
  await page.locator(`.issue-table tbody tr:first-child button[aria-label^="Status: ${current}."]`).waitFor();
  await settle(page, 600);

  // Same change with simulated failures on: the pill flips, then rolls back.
  await page.evaluate(() => sessionStorage.setItem('triage-chaos', 'on'));
  await page.reload();
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  await firstStatus.click();
  await page.getByRole('menuitemradio', { name: target }).click();
  await page.waitForTimeout(250);
  await shot(page, 'optimistic-pending', 'Optimistic value shown while the request is in flight');
  await page.getByText(/change reverted/).waitFor();
  await settle(page, 300);
  await shot(page, 'optimistic-rollback', 'Request failed → value and counts rolled back, error toast');
  await page.evaluate(() => sessionStorage.removeItem('triage-chaos'));

  // Row actions menu.
  await page.reload();
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  await page
    .getByRole('button', { name: /^Actions for/ })
    .first()
    .click();
  await page.getByRole('menu').waitFor();
  await settle(page, 200);
  await shot(page, 'row-actions', 'Row actions menu (open, edit, delete)');

  await context.close();
}

async function stateScreens(browser) {
  const context = await newContext(browser);
  await signIn(context);
  const page = await context.newPage();

  // Loading: hold the list request until the skeleton has been captured.
  let release;
  const held = new Promise((resolveHeld) => (release = resolveHeld));
  await page.route(isListRequest, async (route) => {
    await held;
    await route.continue().catch(() => {}); // the request may have been aborted meanwhile
  });
  await page.goto('/issues');
  await page.locator('[aria-label="Loading issues"]').waitFor();
  await page.waitForTimeout(400);
  await shot(page, 'state-loading', 'Loading state (skeleton rows)');
  release();
  await page.locator('.issue-table tbody tr').first().waitFor();
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // Error: the API answers 500 (after the client's retries the error panel shows).
  await page.route(isListRequest, (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'INTERNAL_ERROR', message: 'Something went wrong on our side' }),
    }),
  );
  await page.goto('/issues?status=open');
  await page.getByText("Couldn't load your issues").waitFor({ timeout: 15_000 });
  await settle(page);
  await shot(page, 'state-error', 'Error state with retry');
  await page.unroute(isListRequest);

  // First run: a brand-new account has no issues yet.
  const empty = { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 };
  const zero = {
    total: 0,
    byStatus: { open: 0, in_progress: 0, closed: 0 },
    openByPriority: { low: 0, medium: 0, high: 0 },
  };
  await page.route(isListRequest, (route) => route.fulfill({ json: empty }));
  await page.route(isStatsRequest, (route) => route.fulfill({ json: zero }));
  await page.goto('/issues');
  await page.getByText('No issues yet').waitFor();
  await settle(page);
  await shot(page, 'state-empty', 'Empty state for a new account');

  await context.close();
}

async function issueScreens(browser) {
  const context = await newContext(browser);
  await signIn(context);
  const page = await context.newPage();

  const issues = await allIssues(context);
  const withComments = issues.reduce((best, issue) => (issue.commentCount > best.commentCount ? issue : best));

  await page.goto(`/issues/${withComments.id}`);
  await page.locator('.comments li').first().waitFor();
  await settle(page);
  await shot(page, 'issue-detail', 'Issue detail with properties and comments');

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('alertdialog').waitFor();
  await settle(page, 250);
  await shot(page, 'delete-confirm', 'Delete confirmation');
  await page.keyboard.press('Escape');

  await page.goto(`/issues/${withComments.id}/edit`);
  await page.getByLabel('Title').waitFor();
  await settle(page);
  await shot(page, 'issue-edit', 'Edit form (sends only the changed fields)');

  await page.goto('/issues/new');
  await page.getByLabel('Title').fill('Hi');
  await page.getByRole('button', { name: /^Create/ }).click();
  await page.locator('.field-error').first().waitFor();
  await settle(page);
  await shot(page, 'new-issue-validation', 'New issue: server validation errors next to the field');

  await page.goto('/issues/000000000000000000000000');
  await page.getByText('Issue not found').waitFor();
  await settle(page);
  await shot(page, 'issue-not-found', "404 page for a missing (or someone else's) issue");

  await context.close();
}

async function darkScreens(browser) {
  const context = await newContext(browser, { theme: 'dark' });
  await signIn(context);
  const page = await context.newPage();

  await page.goto('/issues');
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  await shot(page, 'dark-issues-list', 'Dark theme: issue list');

  const issues = await allIssues(context);
  const withComments = issues.reduce((best, issue) => (issue.commentCount > best.commentCount ? issue : best));
  await page.goto(`/issues/${withComments.id}`);
  await page.locator('.comments li').first().waitFor();
  await settle(page);
  await shot(page, 'dark-issue-detail', 'Dark theme: issue detail');

  await context.close();

  const authContext = await newContext(browser, { theme: 'dark' });
  const authPage = await authContext.newPage();
  await authPage.goto('/login');
  await settle(authPage);
  await shot(authPage, 'dark-login', 'Dark theme: sign-in page');
  await authContext.close();
}

async function mobileScreens(browser) {
  const context = await newContext(browser, { viewport: MOBILE, scale: 2 });
  await signIn(context);
  const page = await context.newPage();

  await page.goto('/issues');
  await page.locator('.issue-table tbody tr').first().waitFor();
  await settle(page);
  await shot(page, 'mobile-issues-list', 'Mobile: issue list');

  await page.getByRole('button', { name: 'Open menu' }).click();
  await settle(page, 300);
  await shot(page, 'mobile-menu', 'Mobile: navigation drawer');

  const issues = await allIssues(context);
  const withComments = issues.reduce((best, issue) => (issue.commentCount > best.commentCount ? issue : best));
  await page.goto(`/issues/${withComments.id}`);
  await page.locator('.comments li').first().waitFor();
  await settle(page);
  await shot(page, 'mobile-issue-detail', 'Mobile: issue detail');

  await context.close();
}

/** Runs the API test suite and renders its output as a terminal-style image. */
async function testRunScreen(browser) {
  console.log('  … running the API tests (npx vitest run)');
  const run = spawnSync('npx vitest run --reporter=verbose', {
    cwd: join(ROOT, 'server'),
    shell: true,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  });
  const output = `${run.stdout}${run.stderr}`
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .filter((line) => !/^npm (notice|warn)/.test(line))
    .join('\n')
    .trim();

  const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = escape(output)
    .split('\n')
    .map((line) => {
      if (/^\s*(✓|√)/.test(line)) return `<span class="pass">${line}</span>`;
      if (/^\s*(×|✗|FAIL)/.test(line)) return `<span class="fail">${line}</span>`;
      if (/^\s*(Test Files|Tests|Duration|Start at)/.test(line)) return `<span class="sum">${line}</span>`;
      return line;
    })
    .join('\n');

  const context = await browser.newContext({ viewport: { width: 1100, height: 200 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.setContent(`<!doctype html><html><head><style>
    body { margin: 0; padding: 28px; background: #e9e6df; font: 13px/1.55 ui-monospace, 'Cascadia Code', Consolas, monospace; }
    .term { background: #16151a; color: #d8d6de; border-radius: 12px; box-shadow: 0 18px 50px rgba(0,0,0,.25); overflow: hidden; }
    .bar { display: flex; gap: 8px; align-items: center; padding: 12px 16px; background: #222027; color: #8d8a96; }
    .dot { width: 12px; height: 12px; border-radius: 50%; } .r { background: #ff5f57 } .y { background: #febc2e } .g { background: #28c840 }
    .bar span { margin-left: 12px; } pre { margin: 0; padding: 18px 22px 22px; white-space: pre-wrap; }
    .pass { color: #a3e635; } .fail { color: #f87171; } .sum { color: #fff; font-weight: 700; } .cmd { color: #818cf8; }
  </style></head><body><div class="term"><div class="bar"><i class="dot r"></i><i class="dot y"></i><i class="dot g"></i>
  <span>server — npm test</span></div><pre><span class="cmd">$ npm test</span>\n\n${lines}</pre></div></body></html>`);
  await shot(page, 'api-tests', `API tests (exit code ${run.status})`, { fullPage: true });
  await context.close();
  if (run.status !== 0) console.warn('  ! the test run failed; see the screenshot');
}

/* --------------------------------------------------------------- zip ---- */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

/** Minimal store-only zip writer (PNGs are already compressed). */
function writeZip(zipPath, files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    chunks.push(local, nameBytes, data);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((sum, b) => sum + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  writeFileSync(zipPath, Buffer.concat([...chunks, ...central, end]));
}

/* -------------------------------------------------------------- main ---- */

const health = await fetch(`${BASE_URL}/api/health`).catch(() => null);
if (!health?.ok) {
  console.error(`The app isn't reachable at ${BASE_URL}. Start it with \`npm run dev\` first.`);
  process.exit(1);
}

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const browser = await launch();
console.log(`Capturing ${BASE_URL} → docs/screenshots/`);
try {
  await authScreens(browser);
  await listScreens(browser);
  await stateScreens(browser);
  await issueScreens(browser);
  await darkScreens(browser);
  await mobileScreens(browser);
  if (!skipTests) await testRunScreen(browser);
} finally {
  await browser.close();
}

const index = ['# Screenshots', '', ...captured.map(({ file, note }) => `- \`${file}\` — ${note}`), ''].join('\n');
writeFileSync(join(OUT_DIR, 'README.md'), index);

const files = readdirSync(OUT_DIR)
  .sort()
  .map((name) => ({ name: `screenshots/${name}`, data: readFileSync(join(OUT_DIR, name)) }));
writeZip(ZIP_PATH, files);
console.log(`\n${captured.length} screenshots → docs/screenshots/, bundled into screenshots.zip`);
