import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, isApiError } from '../../lib/api';
import type { User } from '../../lib/types';

export const authKeys = {
  me: ['auth', 'me'] as const,
};

/** The signed-in user, or null. The cookie is httpOnly, so asking the API is the only way to know. */
export const meQuery = queryOptions({
  queryKey: authKeys.me,
  queryFn: async ({ signal }): Promise<User | null> => {
    try {
      const { user } = await api.get<{ user: User }>('/auth/me', { signal });
      return user;
    } catch (error) {
      if (isApiError(error) && error.status === 401) return null;
      throw error;
    }
  },
  staleTime: 5 * 60_000,
});

type Credentials = { email: string; password: string };

function useSignedIn() {
  const queryClient = useQueryClient();
  return (user: User) => {
    // Drop anything cached for a previous user before storing the new session.
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
    queryClient.setQueryData(authKeys.me, user);
  };
}

export function useLogin() {
  const signedIn = useSignedIn();
  return useMutation({
    mutationFn: (input: Credentials) => api.post<{ user: User }>('/auth/login', input).then((r) => r.user),
    onSuccess: signedIn,
  });
}

export function useRegister() {
  const signedIn = useSignedIn();
  return useMutation({
    mutationFn: (input: Credentials & { name: string }) =>
      api.post<{ user: User }>('/auth/register', input).then((r) => r.user),
    onSuccess: signedIn,
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>('/auth/logout'),
    onSettled: () => {
      queryClient.setQueryData(authKeys.me, null);
    },
  });
}
