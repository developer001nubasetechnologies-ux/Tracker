import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { authKeys } from './features/auth/queries';
import { isApiError } from './lib/api';
import { createAppRouter } from './router';
import './styles/app.css';

/**
 * A 401 from any query or mutation while we think we're signed in means the
 * session expired: forget the user and send them to the login page, coming back
 * to the same URL afterwards.
 */
function handleSessionExpiry(error: unknown) {
  if (!isApiError(error) || error.status !== 401 || error.code !== 'UNAUTHORIZED') return;
  if (!queryClient.getQueryData(authKeys.me)) return;

  queryClient.setQueryData(authKeys.me, null);
  toast.error('Your session has expired. Please sign in again.');
  void router.navigate({ to: '/login', search: { redirect: router.state.location.href } });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // 4xx responses won't fix themselves; retry only network/5xx failures.
      retry: (failureCount, error) =>
        !(isApiError(error) && error.status >= 400 && error.status < 500) && failureCount < 2,
    },
  },
  queryCache: new QueryCache({ onError: handleSessionExpiry }),
  mutationCache: new MutationCache({ onError: handleSessionExpiry }),
});

const router = createAppRouter(queryClient);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      {import.meta.env.DEV && <ReactQueryDevtools buttonPosition="bottom-right" />}
    </QueryClientProvider>
  </StrictMode>,
);
