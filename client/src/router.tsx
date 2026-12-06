import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { AppShell } from './app/AppShell';
import { NotFoundPage, RootErrorPage, RootLayout } from './app/RootLayout';
import { AuthLayout } from './features/auth/AuthLayout';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { meQuery } from './features/auth/queries';
import { EditIssuePage } from './features/issues/EditIssuePage';
import { IssueDetailPage } from './features/issues/IssueDetailPage';
import { IssuesPage } from './features/issues/IssuesPage';
import { NewIssuePage } from './features/issues/NewIssuePage';
import { issueCommentsQuery, issueDetailQuery, issueListQuery, issueStatsQuery } from './features/issues/queries';
import { parseIssueSearch, searchToFilters } from './features/issues/search';

export type RouterContext = { queryClient: QueryClient };

/** Only same-site paths are allowed as a post-login redirect (no open redirects). */
const safeRedirect = (value: unknown) =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : undefined;

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
  errorComponent: RootErrorPage,
});

/* ------------------------------------------------------------ signed out ---- */

const authLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_auth',
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(meQuery);
    if (user) throw redirect({ to: '/issues' });
  },
  component: AuthLayout,
});

const validateAuthSearch = (search: Record<string, unknown>): { redirect?: string } => ({
  redirect: safeRedirect(search.redirect),
});

const loginRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/login',
  validateSearch: validateAuthSearch,
  component: LoginPage,
});

const registerRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: '/register',
  validateSearch: validateAuthSearch,
  component: RegisterPage,
});

/* ------------------------------------------------------------- signed in ---- */

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  beforeLoad: async ({ context, location }) => {
    const user = await context.queryClient.ensureQueryData(meQuery);
    if (!user) throw redirect({ to: '/login', search: { redirect: location.href } });
    return { user };
  },
  component: AppShell,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/issues' });
  },
});

// Loaders only *prefetch* (not awaited): pages render immediately and show their
// own loading states, while hovering a link warms the cache (defaultPreload: 'intent').
const issuesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/issues',
  validateSearch: parseIssueSearch,
  loaderDeps: ({ search }) => searchToFilters(search),
  loader: ({ context, deps }) => {
    void context.queryClient.prefetchQuery(issueListQuery(deps));
    void context.queryClient.prefetchQuery(issueStatsQuery());
  },
  component: IssuesPage,
});

const newIssueRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/issues/new',
  component: NewIssuePage,
});

const issueDetailRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/issues/$issueId',
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(issueDetailQuery(params.issueId));
    void context.queryClient.prefetchQuery(issueCommentsQuery(params.issueId));
  },
  component: IssueDetailPage,
});

const editIssueRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/issues/$issueId/edit',
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(issueDetailQuery(params.issueId));
  },
  component: EditIssuePage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  authLayoutRoute.addChildren([loginRoute, registerRoute]),
  appLayoutRoute.addChildren([issuesRoute, newIssueRoute, issueDetailRoute, editIssueRoute]),
]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    // Freshness is TanStack Query's job; let every preload/loader call through to it.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
