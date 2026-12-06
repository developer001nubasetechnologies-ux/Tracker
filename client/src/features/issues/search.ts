import { z } from 'zod';
import { ISSUE_PRIORITIES, ISSUE_STATUSES, type IssuePriority, type IssueStatus } from '../../lib/types';
import type { IssueFilters } from './queries';

/**
 * Typed search params for /issues. Anything invalid in a hand-edited or stale
 * URL falls back to "no filter" instead of crashing the page. Defaults (page 1,
 * empty search) are kept out of the URL so links stay canonical.
 */
const issueSearchSchema = z.object({
  status: z.enum(ISSUE_STATUSES).optional().catch(undefined),
  priority: z.enum(ISSUE_PRIORITIES).optional().catch(undefined),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined)
    .catch(undefined),
  page: z.coerce.number().int().min(2).optional().catch(undefined),
});

/** Every key optional, so `<Link to="/issues">` needs no search and `search={{ status: 'open' }}` is enough. */
export type IssueSearch = {
  status?: IssueStatus;
  priority?: IssuePriority;
  q?: string;
  page?: number;
};

/**
 * Every key is returned, invalid ones as `undefined`: TanStack Router merges the
 * validated object over the raw URL search, so a missing key would let a raw
 * value such as `?status=bogus` leak through. Undefined values are not written to the URL.
 */
export const parseIssueSearch = (search: Record<string, unknown>): IssueSearch => {
  const { status, priority, q, page } = issueSearchSchema.parse(search);
  return { status, priority, q, page };
};

export const searchToFilters = (search: IssueSearch): IssueFilters => ({
  status: search.status,
  priority: search.priority,
  q: search.q,
  page: search.page ?? 1,
});

export const hasActiveFilters = (search: IssueSearch) => Boolean(search.status || search.priority || search.q);
