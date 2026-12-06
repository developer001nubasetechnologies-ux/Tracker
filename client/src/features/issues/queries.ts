import { keepPreviousData, queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { toast } from 'sonner';
import { ApiError, api } from '../../lib/api';
import { chaos } from '../../lib/stores';
import {
  STATUS_LABEL,
  PRIORITY_LABEL,
  issueKey,
  type Issue,
  type IssueComment,
  type IssueInput,
  type IssueListResponse,
  type IssuePriority,
  type IssueStats,
  type IssueStatus,
} from '../../lib/types';

/* ----------------------------------------------------------------- keys ---- */

export type IssueFilters = {
  status?: IssueStatus;
  priority?: IssuePriority;
  q?: string;
  page: number;
};

/** Hierarchical keys so one invalidateQueries({ queryKey: issueKeys.lists() }) hits every page/filter. */
export const issueKeys = {
  all: ['issues'] as const,
  lists: () => [...issueKeys.all, 'list'] as const,
  list: (filters: IssueFilters) => [...issueKeys.lists(), filters] as const,
  details: () => [...issueKeys.all, 'detail'] as const,
  detail: (id: string) => [...issueKeys.details(), id] as const,
  comments: (id: string) => [...issueKeys.all, 'comments', id] as const,
  stats: () => [...issueKeys.all, 'stats'] as const,
};

/* -------------------------------------------------------------- queries ---- */

function toSearchParams(filters: IssueFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.q) params.set('q', filters.q);
  if (filters.page > 1) params.set('page', String(filters.page));
  return params.toString();
}

export const issueListQuery = (filters: IssueFilters) =>
  queryOptions({
    queryKey: issueKeys.list(filters),
    queryFn: ({ signal }) => api.get<IssueListResponse>(`/issues?${toSearchParams(filters)}`, { signal }),
    // Keep showing the previous page while the next one loads (no flashing skeletons on paging).
    placeholderData: keepPreviousData,
  });

export const issueDetailQuery = (id: string) =>
  queryOptions({
    queryKey: issueKeys.detail(id),
    queryFn: ({ signal }) => api.get<{ issue: Issue }>(`/issues/${id}`, { signal }).then((r) => r.issue),
  });

export const issueCommentsQuery = (id: string) =>
  queryOptions({
    queryKey: issueKeys.comments(id),
    queryFn: ({ signal }) =>
      api.get<{ items: IssueComment[] }>(`/issues/${id}/comments`, { signal }).then((r) => r.items),
  });

export const issueStatsQuery = () =>
  queryOptions({
    queryKey: issueKeys.stats(),
    queryFn: ({ signal }) => api.get<IssueStats>('/issues/stats', { signal }),
  });

/** After any write, mark every list (all pages/filters) and the stats as stale. Active ones refetch now. */
function invalidateCollections(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: issueKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: issueKeys.stats() }),
  ]);
}

/* ------------------------------------------------------------ mutations ---- */

export function useCreateIssue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: IssueInput) => api.post<{ issue: Issue }>('/issues', input).then((r) => r.issue),
    onSuccess: (issue) => {
      queryClient.setQueryData(issueKeys.detail(issue.id), issue);
      void invalidateCollections(queryClient);
    },
  });
}

export function useUpdateIssue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<IssueInput> }) =>
      api.patch<{ issue: Issue }>(`/issues/${id}`, input).then((r) => r.issue),
    onSuccess: (issue) => {
      queryClient.setQueryData(issueKeys.detail(issue.id), issue);
      void invalidateCollections(queryClient);
    },
  });
}

/** Drops a deleted issue's detail and comments from the cache. */
export function forgetIssue(queryClient: QueryClient, id: string, { onlyUnobserved = false } = {}) {
  for (const queryKey of [issueKeys.detail(id), issueKeys.comments(id)]) {
    queryClient.removeQueries({
      queryKey,
      exact: true,
      predicate: (query) => !onlyUnobserved || query.getObserversCount() === 0,
    });
  }
}

export function useDeleteIssue() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/issues/${id}`),
    onSuccess: (_data, id) => {
      // Entries still rendered by a mounted detail page are left alone: removing them
      // now would make that page refetch (and 404). The page calls forgetIssue() after
      // it has navigated away.
      forgetIssue(queryClient, id, { onlyUnobserved: true });
      void invalidateCollections(queryClient);
    },
  });
}

/* ------------------------------------------- optimistic quick updates ---- */

type QuickPatch = { status?: IssueStatus; priority?: IssuePriority };
type QuickUpdateVars = { issue: Issue; patch: QuickPatch; isUndo?: boolean };

const QUICK_UPDATE_KEY = [...issueKeys.all, 'quick-update'] as const;

/** Writes `patch` into every cached list page that contains the issue, its detail entry and the stats. */
function patchCaches(queryClient: QueryClient, issue: Pick<Issue, 'id' | 'status'>, patch: QuickPatch) {
  queryClient.setQueriesData<IssueListResponse>({ queryKey: issueKeys.lists() }, (old) =>
    old ? { ...old, items: old.items.map((item) => (item.id === issue.id ? { ...item, ...patch } : item)) } : old,
  );
  queryClient.setQueryData<Issue>(issueKeys.detail(issue.id), (old) => (old ? { ...old, ...patch } : old));

  if (patch.status && patch.status !== issue.status) {
    const from = issue.status;
    const to = patch.status;
    queryClient.setQueryData<IssueStats>(issueKeys.stats(), (old) =>
      old
        ? {
            ...old,
            byStatus: { ...old.byStatus, [from]: Math.max(0, old.byStatus[from] - 1), [to]: old.byStatus[to] + 1 },
          }
        : old,
    );
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Status/priority change from the list (and the detail sidebar) with an optimistic
 * update: the caches change immediately, and the change is rolled back if the
 * request fails.
 */
export function useQuickUpdateIssue() {
  const queryClient = useQueryClient();
  const mutateRef = useRef<(vars: QuickUpdateVars) => void>(undefined);

  const mutation = useMutation({
    mutationKey: QUICK_UPDATE_KEY,
    mutationFn: async ({ issue, patch }: QuickUpdateVars) => {
      if (chaos.isOn()) {
        await sleep(900);
        throw new ApiError(503, 'Simulated network failure (demo mode is on)', 'SIMULATED_FAILURE');
      }
      return api.patch<{ issue: Issue }>(`/issues/${issue.id}`, patch).then((r) => r.issue);
    },

    onMutate: async ({ issue, patch }) => {
      // Stop in-flight fetches from overwriting the optimistic value when they land.
      await queryClient.cancelQueries({ queryKey: issueKeys.lists() });
      await queryClient.cancelQueries({ queryKey: issueKeys.detail(issue.id) });
      await queryClient.cancelQueries({ queryKey: issueKeys.stats() });

      const previous: QuickPatch = {};
      if (patch.status) previous.status = issue.status;
      if (patch.priority) previous.priority = issue.priority;

      patchCaches(queryClient, issue, patch);
      return { previous };
    },

    onError: (error, { issue, patch }, context) => {
      // Roll back only the fields this mutation touched (other quick edits may be in flight).
      if (context) patchCaches(queryClient, { id: issue.id, status: patch.status ?? issue.status }, context.previous);
      toast.error(`Couldn't update ${issueKey(issue)} — change reverted`, { description: error.message });
    },

    onSuccess: (updated, { issue, patch, isUndo }) => {
      queryClient.setQueryData(issueKeys.detail(updated.id), updated);
      if (isUndo) return;

      const label = patch.status
        ? `moved to ${STATUS_LABEL[patch.status]}`
        : `set to ${PRIORITY_LABEL[patch.priority!]} priority`;
      const revert: QuickPatch = patch.status ? { status: issue.status } : { priority: issue.priority };

      toast.success(`${issueKey(updated)} ${label}`, {
        action: { label: 'Undo', onClick: () => mutateRef.current?.({ issue: updated, patch: revert, isUndo: true }) },
      });
    },

    onSettled: () => {
      // Refetch once the last overlapping quick edit settles, so a slow response
      // for an earlier edit cannot overwrite a later optimistic value.
      if (queryClient.isMutating({ mutationKey: QUICK_UPDATE_KEY }) === 1) {
        void invalidateCollections(queryClient);
      }
    },
  });

  mutateRef.current = mutation.mutate;
  return mutation;
}

/* ------------------------------------------------------------- comments ---- */

export function useAddComment(issueId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      api.post<{ comment: IssueComment }>(`/issues/${issueId}/comments`, { body }).then((r) => r.comment),
    onSuccess: (comment) => {
      queryClient.setQueryData<IssueComment[]>(issueKeys.comments(issueId), (old) => [...(old ?? []), comment]);
      queryClient.setQueryData<Issue>(issueKeys.detail(issueId), (old) =>
        old ? { ...old, commentCount: old.commentCount + 1 } : old,
      );
      void queryClient.invalidateQueries({ queryKey: issueKeys.lists() });
    },
  });
}

export function useDeleteComment(issueId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => api.delete(`/issues/${issueId}/comments/${commentId}`),
    onSuccess: (_data, commentId) => {
      queryClient.setQueryData<IssueComment[]>(issueKeys.comments(issueId), (old) =>
        old?.filter((comment) => comment.id !== commentId),
      );
      queryClient.setQueryData<Issue>(issueKeys.detail(issueId), (old) =>
        old ? { ...old, commentCount: Math.max(0, old.commentCount - 1) } : old,
      );
      void queryClient.invalidateQueries({ queryKey: issueKeys.lists() });
    },
  });
}
