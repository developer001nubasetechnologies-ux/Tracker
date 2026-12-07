# Triage: a small issue tracker

A full-stack issue tracker: **Express + MongoDB (Mongoose)** on the server and **React + Vite + TanStack Query** on the client. Both sides are written in TypeScript.

![Issue list](docs/screenshots/04-issues-list.png)

<table>
  <tr>
    <td><img src="docs/screenshots/16-issue-detail.png" alt="Issue detail" /></td>
    <td><img src="docs/screenshots/11-optimistic-rollback.png" alt="Optimistic update rolled back" /></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/21-dark-issues-list.png" alt="Dark theme" /></td>
    <td><img src="docs/screenshots/03-register-validation.png" alt="Server validation errors" /></td>
  </tr>
</table>

The [docs/screenshots/](docs/screenshots/README.md) folder has all 27 screens. `npm run screenshots` re-creates them and writes `screenshots.zip`.

---

## Contents

- [What's in it](#whats-in-it)
- [Setup](#setup)
- [Deploy to Vercel](#deploy-to-vercel)
- [Scripts](#scripts)
- [API](#api)
- [Project structure](#project-structure)
- [Decisions](#decisions)
- [What I would improve with more time](#what-i-would-improve-with-more-time)

## What's in it

| Requirement                                                            | Where                                                                                                                                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Register, login, logout; bcrypt; httpOnly cookie                       | [auth.routes.ts](server/src/routes/auth.routes.ts), [session.ts](server/src/lib/session.ts)                                                                                           |
| Issue CRUD (title, description, status, priority)                      | [issues.routes.ts](server/src/routes/issues.routes.ts), [issue.model.ts](server/src/models/issue.model.ts)                                                                            |
| Users see only their own issues; 401 when signed out; 404 for others'  | `findOwnedIssue()` in [issues.routes.ts](server/src/routes/issues.routes.ts), [auth middleware](server/src/middleware/auth.ts)                                                        |
| Zod validation, 400 with field errors shown next to the fields         | [schemas/](server/src/schemas), [validate.ts](server/src/lib/validate.ts), [useServerErrors.ts](client/src/lib/useServerErrors.ts), `Field` in [ui.tsx](client/src/components/ui.tsx) |
| Filter by status/priority, newest first, 10 per page, state in the URL | `GET /api/issues`, [search.ts](client/src/features/issues/search.ts), [router.tsx](client/src/router.tsx)                                                                             |
| TanStack Query queries and mutations; loading/error/empty states       | [features/issues/queries.ts](client/src/features/issues/queries.ts), [IssuesPage.tsx](client/src/features/issues/IssuesPage.tsx)                                                      |
| Quick status change, optimistic with rollback                          | `useQuickUpdateIssue()` in [queries.ts](client/src/features/issues/queries.ts), [PropertyMenus.tsx](client/src/features/issues/PropertyMenus.tsx)                                     |
| Mongoose validation, an index for the list query, seed script          | [models/](server/src/models), [seed.ts](server/src/scripts/seed.ts)                                                                                                                   |
| API tests (15, Vitest + Supertest), including cross-user access        | [server/tests/](server/tests)                                                                                                                                                         |
| `.env.example`, no secrets committed                                   | [server/.env.example](server/.env.example), [.gitignore](.gitignore)                                                                                                                  |
| **Extras:** TypeScript on both sides                                   | strict `tsconfig` on both sides                                                                                                                                                       |
| **Extras:** TanStack Router with typed search params                   | [router.tsx](client/src/router.tsx), [search.ts](client/src/features/issues/search.ts)                                                                                                |
| **Extras:** TanStack Table                                             | [IssueTable.tsx](client/src/features/issues/IssueTable.tsx)                                                                                                                           |
| **Extras:** Comments                                                   | [comment.model.ts](server/src/models/comment.model.ts), [Comments.tsx](client/src/features/issues/Comments.tsx)                                                                       |

Also included:

- **Dashboard and navigation:** a stats strip with status counts, a sidebar with live counts per view, and title search.
- **Quick edits:** an Undo toast after each quick edit, and a "Simulate failures" switch (development only) to show the rollback on demand.
- **Theme and layout:** light, dark and system themes with no flash on load; a responsive layout with a mobile drawer.
- **Keyboard shortcuts:** <kbd>C</kbd> new issue, <kbd>/</kbd> search, <kbd>E</kbd> edit, <kbd>Ctrl/⌘</kbd>+<kbd>Enter</kbd> save.
- **Issue keys:** each user's issues are numbered `TRI-1`, `TRI-2`, …

## Setup

**You need:** Node.js **20.12+** (developed on Node 24) and npm 10+. You also need a MongoDB, from any of these four options:

| Option               | How                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| MongoDB Atlas (free) | Create an M0 cluster and a database user, and allow your IP. Then use `mongodb+srv://<user>:<password>@<cluster>/issue-tracker` (keep the `/issue-tracker` database name).           |
| Docker               | `docker compose up -d` starts `mongo:8` on `localhost:27017`.                                                                                                                        |
| Local install        | `mongodb://127.0.0.1:27017/issue-tracker`                                                                                                                                            |
| No install           | `npm run db:memory` downloads and runs a mongod on port 27017 (`mongodb-memory-server`; data is kept in `server/.mongo-data`). On Windows it needs the Visual C++ 2015-2022 runtime. |

Then:

```bash
# 1. Install (npm workspaces: installs server and client)
npm install

# 2. Configure the API
cp server/.env.example server/.env
#    → set MONGODB_URI, and JWT_SECRET (generate one):
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 3. Seed demo data (safe to re-run: it replaces the two demo accounts)
npm run seed

# 4. Run API (:4000) and web app (:5173) together
npm run dev
```

Open **http://localhost:5173** and sign in with:

| Account            | Password      | Data                          |
| ------------------ | ------------- | ----------------------------- |
| `demo@example.com` | `password123` | 32 issues with comments       |
| `sam@example.com`  | `password123` | 3 issues (to check isolation) |

In development, Vite proxies `/api` to the API, so the browser sees a single origin and needs no CORS. In production, the API also serves the built client:

```bash
npm run build
NODE_ENV=production npm start      # http://localhost:4000 serves the SPA and /api
```

### Tests

```bash
npm test
```

By default each run starts an **in-memory MongoDB** (`mongodb-memory-server`), so nothing outside the process is touched.

If that binary can't run on your machine (for example, Windows without the VC++ runtime), set `MONGODB_TEST_URI` in `server/.env` to any MongoDB server, Atlas included. Each test file then creates its own `triage-test-<random>` database and drops it afterwards.

![API tests](docs/screenshots/27-api-tests.png)

## Deploy to Vercel

The app deploys to Vercel as **one project with two [services](https://vercel.com/docs/services)** (a Beta feature), declared in [vercel.json](vercel.json):

| Service  | Root      | Framework | Public path                        | What it is                                                                                                   |
| -------- | --------- | --------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `server` | `server/` | Express   | `/api/*`                           | [server/src/app.ts](server/src/app.ts), which default-exports the Express app and runs as a Vercel Function. |
| `client` | `client/` | Vite      | everything else (`/`, `/issues/…`) | The built SPA. Unknown paths fall back to `index.html` so client-side routes load.                           |

- Vercel builds each service separately.
- The API receives the full path (`/api/issues` stays `/api/issues`), so the Express routes need no prefix changes.
- Both services share one domain. The browser calls `/api/...` on the same origin, so the `SameSite=Lax` session cookie stays first-party and no CORS is needed.
- Neither service calls the other server-side, so there are no service bindings.

1. **Import the repository** in Vercel and leave **Root Directory** as the repository root (`./`), not `server` or `client`. Builds are configured per service in `vercel.json`, so leave the project's framework, install and build commands on their defaults.
2. **Add environment variables** (Production and Preview):
   - `MONGODB_URI`: your Atlas connection string, including the database name (`…mongodb.net/issue-tracker`);
   - `JWT_SECRET`: 32 or more random characters;
   - optionally `SESSION_DAYS` and `BCRYPT_ROUNDS`.

   You don't need to set `NODE_ENV`: on Vercel the API runs in production mode by default (Secure cookie, trusted proxy).

   Environment variables only reach deployments made after you save them, so **redeploy** after adding or changing one. If one is missing or invalid, the app's error screen names it (never its value) rather than failing with a bare 500.

3. **Allow Vercel to reach Atlas:** Vercel Functions don't have fixed IP addresses. In Atlas, go to **Network Access** and add `0.0.0.0/0`; the database user's password still protects the cluster.
4. **Seed once from your machine** (`npm run seed` with the same `MONGODB_URI`) if the database is empty, then deploy.

To run both services together locally the way Vercel routes them, use `vercel dev` (Vercel CLI 47.0.5 or later). `npm run dev` stays the everyday setup.

Two settings in the repo exist only for Vercel:

- **The server service's `buildCommand` is `npm run typecheck`.** Without it, Vercel runs the server's `build` script (`tsc` to `server/dist`) and deploys `dist/` as the function. That folder has no `package.json` with `"type": "module"`, so Node loads `app.js` as CommonJS and crashes with "Cannot use import statement outside a module". With the type-check as the build step, the deploy fails on type errors, no `dist/` is written, and Vercel bundles `src/app.ts` itself as ESM (`.mjs`).
- **`server/tsconfig.json` sets `typeRoots` explicitly.** Vercel's older Express build type-checks through a temporary tsconfig that extends this one from another folder. Without `typeRoots`, TypeScript can't find `@types/node` from there and fails with `TS2688`.

## Scripts

Run them from the repository root.

| Script                | What it does                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | API (tsx watch) and Vite dev server                                                                                                               |
| `npm run seed`        | Seeds the demo accounts and syncs indexes                                                                                                         |
| `npm test`            | API tests (Vitest + Supertest)                                                                                                                    |
| `npm run typecheck`   | `tsc --noEmit` for server and client                                                                                                              |
| `npm run build`       | Compiles the API to `server/dist` and builds the client to `client/dist`                                                                          |
| `npm start`           | Runs the compiled API (and, with `NODE_ENV=production`, serves the client)                                                                        |
| `npm run format`      | Prettier                                                                                                                                          |
| `npm run screenshots` | Captures every screen with Playwright into `docs/screenshots/` and `screenshots.zip`. Needs the dev servers running and Edge or Chrome installed. |
| `npm run db:memory`   | A local MongoDB with nothing to install                                                                                                           |

## API

All bodies are JSON. Errors always have the shape `{ code, message, fieldErrors? }`.

| Method   | Path                                  | Notes                                                                                                  |
| -------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `POST`   | `/api/auth/register`                  | `{ name, email, password }`, sets the session cookie. Returns 400 (field errors) or 409 (email taken). |
| `POST`   | `/api/auth/login`                     | `{ email, password }`, sets the cookie. Returns 401 for wrong credentials.                             |
| `POST`   | `/api/auth/logout`                    | Clears the cookie (204).                                                                               |
| `GET`    | `/api/auth/me`                        | The current user, or 401.                                                                              |
| `GET`    | `/api/issues?status&priority&q&page`  | Newest first, 10 per page: `{ items, page, pageSize, total, totalPages }`                              |
| `GET`    | `/api/issues/stats`                   | Counts by status, and open issues by priority.                                                         |
| `POST`   | `/api/issues`                         | `{ title, description?, status?, priority? }` returns 201.                                             |
| `GET`    | `/api/issues/:id`                     | 404 if missing, malformed, **or owned by someone else**.                                               |
| `PATCH`  | `/api/issues/:id`                     | Any subset of the fields; an empty body is a 400.                                                      |
| `DELETE` | `/api/issues/:id`                     | Also deletes the issue's comments (204).                                                               |
| `GET`    | `/api/issues/:id/comments`            | Oldest first.                                                                                          |
| `POST`   | `/api/issues/:id/comments`            | `{ body }`                                                                                             |
| `DELETE` | `/api/issues/:id/comments/:commentId` | Deletes one comment.                                                                                   |

All `/api/issues` routes return **401** without a valid session.

## Project structure

```
├── server/                 Express 5 API (ESM, TypeScript)
│   ├── src/
│   │   ├── config/env.ts           env vars validated with Zod at boot
│   │   ├── lib/                    HttpError, Zod parse helper, JWT cookie session
│   │   ├── middleware/             requireAuth, error handler (Zod/Mongoose/duplicate key → 4xx)
│   │   ├── models/                 User, Issue (indexes), Comment
│   │   ├── schemas/                Zod request schemas
│   │   ├── routes/                 auth, issues (+ comments, stats)
│   │   ├── scripts/                seed, in-memory mongod
│   │   ├── create-app.ts           createApp(): middleware and routes, shared by both entries
│   │   ├── index.ts                local/Node entry (connect + listen)
│   │   └── app.ts                  Vercel entry: default-exported app, connects on first request
│   └── tests/                      Vitest + Supertest
├── client/                 React 19 + Vite SPA
│   └── src/
│       ├── router.tsx              TanStack Router: route tree, guards, typed search
│       ├── app/                    root layout, app shell, sidebar
│       ├── features/auth/          login/register pages, auth queries
│       ├── features/issues/        list, table, detail, forms, comments, queries
│       ├── components/             UI primitives, icons, confirm dialog
│       ├── lib/                    fetch wrapper, types, formatting, hooks, stores
│       └── styles/app.css          the design system (tokens, light/dark)
├── tools/screenshots.mjs   Playwright screen capture → docs/screenshots + zip
├── vercel.json             Vercel services: server (/api/*) and client (everything else)
└── docker-compose.yml      optional local MongoDB
```

## Decisions

### Auth: a JWT in an httpOnly cookie

- On login or register, the API signs a JWT (`HS256`, `sub` = user id, 7-day expiry by default). It sends the token in the `triage_session` cookie with `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- **Why a cookie rather than `localStorage` plus an `Authorization` header:**
  - JavaScript can't read the token, so an XSS bug can't take the session away with it.
  - The browser attaches the cookie automatically, so the client never handles the token.
- **CSRF:** `SameSite=Lax` keeps the cookie off cross-site `POST`/`PATCH`/`DELETE` requests. The API also only accepts JSON bodies, which a plain cross-site HTML form can't send.
- **Why stateless:** no session store is needed.
  - The cost is that a token can't be revoked before it expires. Logout only clears the cookie.
  - With more time I'd add a per-user `tokenVersion` checked on each request (see below).
- **Passwords:** hashed with **bcryptjs** at cost 12.
  - bcryptjs produces the same `$2b$` hashes as the native `bcrypt` package, without a native build step, so `npm install` works on any machine.
  - Login compares against a dummy hash when the email doesn't exist. Response time therefore doesn't reveal which emails are registered.
  - Registration does reveal it (409 "email taken"), which is the usual trade-off for clear UX.
- **Brute-force protection:** `express-rate-limit` allows 30 failed attempts per 15 minutes per IP on login and register. Successful requests don't count.

### Access control: 404, not 403

- Every issue query includes `owner: currentUser`, so issues are scoped in the database query, not filtered afterwards.
- Someone else's issue gets the **same 404** as one that doesn't exist. A 403 would confirm that the id exists.
- Malformed ids also return 404 (not a 500 `CastError`).
- The test _"does not let a user read, change or delete another user's issue"_ checks `GET`, `PATCH`, `DELETE`, and the comments routes. It also checks the other user's list.

### Validation: one error contract

- Every request body and query string goes through a **Zod** schema (`parse()` in [validate.ts](server/src/lib/validate.ts)). Failures become `400 { code: 'VALIDATION_ERROR', message, fieldErrors: { title: ['…'] } }`.
- Mongoose schemas repeat the important rules (enums, lengths, required) as a second line of defence. The error handler maps them, and duplicate-key errors (409), to the **same shape**.
- On the client, `useServerErrors` reads `fieldErrors` from a failed mutation. The `Field` component renders each message under its input (with `aria-invalid` and `aria-describedby`) and clears it as soon as the user edits that field.
- The forms do no client-side validation, on purpose. The brief asks for server validation, and this way the server is the single source of truth.

### The list query and its index

```js
{ owner: 1, status: 1, priority: 1, createdAt: -1, _id: -1 }
```

- The list always filters by `owner` and sorts by `createdAt desc`. `_id` is the tie-breaker, which keeps paging stable when two issues share a timestamp.
- If status or priority were simply left out of the filter when not chosen, this index couldn't serve the sort, and MongoDB would sort in memory.
- So the route always sends both as **point values**: the chosen value, or `$in` of all three values. MongoDB then reads each (status, priority) combination from the index already in order and merges them (`SORT_MERGE`). There's no blocking in-memory sort for any filter combination.
- A test runs `explain()` on the query and fails if the plan has a `SORT` stage or a collection scan.
- Title search (`q`) is a case-insensitive regex with the input escaped. It's applied after the index narrows the scan to the owner's issues, which is fine at this scale. For large datasets I'd use a text index or Atlas Search.
- Pagination uses `skip`/`limit`, because the brief asks for numbered pages, and `countDocuments` runs in parallel. Deep pages get slower; a keyset cursor would fix that (see improvements).
- A second, unique index `{ owner, number }` backs the per-user keys (`TRI-12`). Numbers come from an atomic `$inc` on a counter in the user document, so creating issues concurrently can't produce duplicates.

### Data fetching (TanStack Query)

- **Query keys:** a key factory (`['issues','list',filters]`, `['issues','detail',id]`, …) lets one `invalidateQueries({ queryKey: ['issues','list'] })` refresh every cached page and filter after create, edit or delete.
- **Route loaders prefetch** list, detail and comments but **don't await** them, so navigation is instant and the page shows its own skeleton. `defaultPreload: 'intent'` starts the fetch when a link is hovered.
- **Paging:** `placeholderData: keepPreviousData` keeps the previous page on screen while the next one loads, with no skeleton flash.
- **Errors:** 4xx errors aren't retried; network and 5xx errors are retried twice. A global `QueryCache`/`MutationCache` handler treats a 401 as an expired session: it clears the user and redirects to `/login?redirect=…`.
- **Delete:** the detail page navigates away first and only then drops its cache entries. Removing them while the page is still mounted would make it refetch and get a 404.

### Optimistic status change

`useQuickUpdateIssue()` is used by the status and priority pills in the table and on the detail page.

1. **`onMutate`** cancels in-flight list, detail and stats fetches, so a late response can't overwrite the optimistic value. It then writes the new value into **every cached list page** that contains the issue, the detail entry and the **stats counts**. It saves only the fields it changed.
2. **`onError`** restores just those fields and shows a toast. Only the touched fields are restored so that another quick edit still in flight isn't clobbered.
3. **`onSuccess`** stores the server's version and shows a toast with **Undo**, which runs the same mutation in reverse.
4. **`onSettled`** refetches lists and stats only when the **last** overlapping quick edit finishes (`isMutating(...) === 1`). This stops a slow first response from overwriting a newer optimistic value.

Pending pills are dimmed. In development, the **Simulate failures** switch in the sidebar makes the request fail after 900 ms, so you can watch the rollback (screenshots 10 and 11).

### URL as state (TanStack Router)

- **Search params:** the list's `status`, `priority`, `q` and `page` are typed search params, validated by a Zod schema with `.catch(undefined)`.
  - A hand-edited URL like `?status=banana&page=-3` corrects itself instead of crashing or reaching the API.
  - Filtered views can be bookmarked and shared, and Back/Forward work.
- **Navigation:** changing a filter resets `page`, and search input is debounced and uses `replace`, so typing doesn't pile up history entries.
- **Route guards:** pathless `_auth` and `_app` layout routes guard the pages in `beforeLoad` using the cached `me` query, and send people back to where they were after login.

### UI

- **No component kit.** [app.css](client/src/styles/app.css) is a small hand-written design system:
  - colour, spacing, radius and shadow tokens, with light and dark sets;
  - Geist, Geist Mono and Instrument Serif type.
- **Radix primitives** (DropdownMenu, AlertDialog) handle focus management, keyboard navigation and ARIA for menus and dialogs. **sonner** renders the toasts.
- **TanStack Table** defines the columns. Columns hide progressively at 1180, 1100, 960 and 720 px, and whole rows are clickable while their pills and menus stay independent.
- **Theme:** an inline script sets `data-theme` before first paint, so a dark-mode user never sees a white flash.

### Repo

- npm workspaces with a root `npm run dev`, which starts both servers via `concurrently`.
- Everything is TypeScript (ESM, `strict`, NodeNext on the server).
- Prettier for formatting.
- Secrets live only in `server/.env`, which git ignores. The server refuses to start with a missing or short `JWT_SECRET`.

## What I would improve with more time

- **Shared contract package:** put the Zod schemas and DTO types in a `packages/shared` workspace that both sides import. The types are currently mirrored by hand in `client/src/lib/types.ts`.
- **Session revocation:**
  - a `tokenVersion` on the user, checked on each request, to enable "log out everywhere" and logout after a password change;
  - or short-lived access tokens with a rotating refresh token.
- **Pagination and search at scale:** keyset (cursor) pagination for deep pages; a text index or Atlas Search for `q`.
- **Testing:**
  - end-to-end tests in CI. The Playwright screenshot script already drives every flow, so turning it into assertions is a short step;
  - component tests for the optimistic hook (rollback with overlapping mutations).
- **CI/CD:** a GitHub Actions workflow running typecheck, tests and build, plus a Dockerfile for one-command deploys.
- **Performance:** route-level code splitting. The client bundle is about 626 kB (194 kB gzipped) in one chunk, and the table and Radix could load lazily.
- **Form UX:** an unsaved-changes guard on the edit form (TanStack Router `useBlocker`).
- **Product features:** assignees, labels, an activity history, markdown descriptions, bulk actions, and live updates over SSE.
- **Ops:** a rate limiter backed by Redis when running more than one API instance, structured request logging, and an `axe` accessibility check in CI.
