import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { Link, getRouteApi, useRouteContext } from '@tanstack/react-router';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PriorityIcon, StatusIcon } from '../../components/icons';
import { Button, EmptyState, ErrorState, Kbd, Skeleton } from '../../components/ui';
import { useDebouncedCallback, useHotkey } from '../../lib/hooks';
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  PRIORITY_LABEL,
  STATUS_LABEL,
  type IssueListResponse,
  type IssueStats,
} from '../../lib/types';
import { IssueTable, IssueTableSkeleton } from './IssueTable';
import { issueListQuery, issueStatsQuery } from './queries';
import { hasActiveFilters, searchToFilters, type IssueSearch } from './search';

const route = getRouteApi('/_app/issues');

/** Filter links are "active" only when the whole search matches (TanStack's default is a partial match). */
const EXACT_MATCH = { exact: true } as const;

export function IssuesPage() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { user } = useRouteContext({ from: '/_app' });
  const filters = searchToFilters(search);

  const list = useQuery(issueListQuery(filters));
  const stats = useQuery(issueStatsQuery());

  // A shared/stale link may point past the last page (e.g. after deletes): jump to the last real page.
  const data = list.data;
  useEffect(() => {
    if (!data || list.isPlaceholderData) return;
    if (data.items.length === 0 && data.total > 0 && filters.page > data.totalPages) {
      void navigate({
        search: (prev) => ({ ...prev, page: data.totalPages > 1 ? data.totalPages : undefined }),
        replace: true,
      });
    }
  }, [data, list.isPlaceholderData, filters.page, navigate]);

  const firstName = user.name.split(' ')[0];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">
            {greeting()}, {firstName}
          </p>
          <h1>Issues</h1>
          <p className="page-sub">
            {stats.data ? (
              <>
                {stats.data.byStatus.open + stats.data.byStatus.in_progress} active
                {stats.data.openByPriority.high > 0 && (
                  <>
                    {' · '}
                    <span className="text-high">{stats.data.openByPriority.high} high priority</span> waiting
                  </>
                )}
              </>
            ) : (
              'Everything you are tracking, newest first.'
            )}
          </p>
        </div>
        <Link to="/issues/new" className="btn btn-accent btn-md header-cta">
          <Plus size={16} /> New issue <Kbd>C</Kbd>
        </Link>
      </header>

      <StatsStrip stats={stats} activeStatus={search.status} />

      <Toolbar search={search} />

      <section
        className={clsx('table-card', list.isPlaceholderData && 'is-stale')}
        aria-busy={list.isFetching}
        aria-label="Issue list"
      >
        {list.isFetching && !list.isPending && <div className="fetch-bar" aria-hidden="true" />}

        {list.isError && list.data && (
          <div className="inline-alert" role="alert">
            Couldn't refresh the list ({list.error.message}). Showing the last results.
            <Button size="sm" variant="ghost" onClick={() => void list.refetch()}>
              Retry
            </Button>
          </div>
        )}

        <ListBody list={list} search={search} />

        {list.data && list.data.total > 0 && <Pagination data={list.data} search={search} />}
      </section>
    </>
  );
}

function ListBody({ list, search }: { list: UseQueryResult<IssueListResponse>; search: IssueSearch }) {
  if (list.isPending) return <IssueTableSkeleton />;

  if (list.isError && !list.data) {
    return (
      <ErrorState
        title="Couldn't load your issues"
        error={list.error}
        onRetry={() => void list.refetch()}
        retrying={list.isFetching}
      />
    );
  }

  if (list.data.items.length === 0) {
    if (hasActiveFilters(search)) {
      return (
        <EmptyState
          title="No issues match these filters"
          description="Try a different status or priority, or clear the filters to see everything."
          action={
            <Link to="/issues" activeOptions={EXACT_MATCH} search={{}} className="btn btn-secondary btn-md">
              <X size={15} /> Clear filters
            </Link>
          }
        />
      );
    }
    if (list.data.total === 0) {
      return (
        <EmptyState
          title="No issues yet"
          description="Track your first bug, task or idea — it only takes a title."
          action={
            <Link to="/issues/new" className="btn btn-accent btn-md">
              <Plus size={15} /> Create your first issue
            </Link>
          }
        />
      );
    }
    return <IssueTableSkeleton rows={3} />; // past the last page; the effect above redirects
  }

  return <IssueTable issues={list.data.items} />;
}

/* -------------------------------------------------------------- stats ---- */

function StatsStrip({ stats, activeStatus }: { stats: UseQueryResult<IssueStats>; activeStatus?: string }) {
  if (stats.isPending || stats.isError) {
    return (
      <div className="stats" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div className="stat stat-skeleton" key={i}>
            <Skeleton width={80} />
            <Skeleton width={40} height={26} />
          </div>
        ))}
      </div>
    );
  }

  const { total, byStatus } = stats.data;
  const done = total ? Math.round((byStatus.closed / total) * 100) : 0;

  return (
    <div className="stats">
      {ISSUE_STATUSES.map((status) => {
        const count = byStatus[status];
        const active = activeStatus === status;
        return (
          <Link
            key={status}
            to="/issues"
            activeOptions={EXACT_MATCH}
            search={active ? {} : { status }}
            className="stat"
            data-status={status}
            data-active={active}
            aria-label={`${STATUS_LABEL[status]}: ${count}. ${active ? 'Clear filter' : 'Filter by this status'}`}
          >
            <span className="stat-label">
              <StatusIcon status={status} size={15} />
              {STATUS_LABEL[status]}
            </span>
            <span className="stat-value">{count}</span>
            <span className="stat-bar">
              <span style={{ width: `${total ? (count / total) * 100 : 0}%` }} />
            </span>
          </Link>
        );
      })}

      <div className="stat stat-ring">
        <svg viewBox="0 0 44 44" className="ring" aria-hidden="true">
          <circle cx="22" cy="22" r="18" className="ring-track" />
          <circle
            cx="22"
            cy="22"
            r="18"
            className="ring-value"
            strokeDasharray={`${(done / 100) * 113.1} 113.1`}
            transform="rotate(-90 22 22)"
          />
        </svg>
        <div>
          <span className="stat-label">Resolved</span>
          <span className="stat-value">
            {done}
            <small>%</small>
          </span>
          <span className="stat-foot">
            {byStatus.closed} of {total} closed
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ toolbar ---- */

function Toolbar({ search }: { search: IssueSearch }) {
  const navigate = route.useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(search.q ?? '');
  const lastPushed = useRef(search.q);

  // Sync the box when the URL changes from elsewhere (back button, sidebar, "clear filters").
  useEffect(() => {
    if (search.q !== lastPushed.current) {
      lastPushed.current = search.q;
      setText(search.q ?? '');
    }
  }, [search.q]);

  const pushSearch = useDebouncedCallback((value: string) => {
    const q = value.trim() || undefined;
    lastPushed.current = q;
    void navigate({ search: (prev) => ({ ...prev, q, page: undefined }), replace: true });
  }, 300);

  useHotkey('/', () => inputRef.current?.focus());

  const active = hasActiveFilters(search);

  return (
    <div className="toolbar" role="search">
      <div className="search-box">
        <Search size={15} className="search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          className="input"
          type="search"
          placeholder="Search titles…"
          aria-label="Search issues by title"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            pushSearch(e.target.value);
          }}
          onKeyDown={(e) => e.key === 'Escape' && inputRef.current?.blur()}
        />
        {!text && <Kbd>/</Kbd>}
      </div>

      <div className="segmented" aria-label="Filter by status">
        <Link
          to="/issues"
          activeOptions={EXACT_MATCH}
          search={{ ...search, status: undefined, page: undefined }}
          className="segment"
          data-active={!search.status}
        >
          All
        </Link>
        {ISSUE_STATUSES.map((status) => (
          <Link
            key={status}
            to="/issues"
            activeOptions={EXACT_MATCH}
            search={{ ...search, status, page: undefined }}
            className="segment"
            data-active={search.status === status}
          >
            <StatusIcon status={status} size={13} />
            {STATUS_LABEL[status]}
          </Link>
        ))}
      </div>

      <div className="segmented" aria-label="Filter by priority">
        <Link
          to="/issues"
          activeOptions={EXACT_MATCH}
          search={{ ...search, priority: undefined, page: undefined }}
          className="segment"
          data-active={!search.priority}
        >
          Any priority
        </Link>
        {ISSUE_PRIORITIES.map((priority) => (
          <Link
            key={priority}
            to="/issues"
            activeOptions={EXACT_MATCH}
            search={{ ...search, priority, page: undefined }}
            className="segment"
            data-active={search.priority === priority}
            title={`${PRIORITY_LABEL[priority]} priority`}
          >
            <PriorityIcon priority={priority} size={13} />
            {PRIORITY_LABEL[priority]}
          </Link>
        ))}
      </div>

      {active && (
        <Link to="/issues" activeOptions={EXACT_MATCH} search={{}} className="btn btn-ghost btn-sm clear-filters">
          <X size={14} /> Clear
        </Link>
      )}
    </div>
  );
}

/* --------------------------------------------------------- pagination ---- */

/** 1 … 4 5 6 … 12 */
function pageItems(current: number, total: number): (number | 'gap')[] {
  const wanted = [...new Set([1, total, current - 1, current, current + 1])]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b);
  const items: (number | 'gap')[] = [];
  wanted.forEach((page, i) => {
    const prev = wanted[i - 1];
    if (prev !== undefined && page - prev === 2) items.push(prev + 1);
    else if (prev !== undefined && page - prev > 2) items.push('gap');
    items.push(page);
  });
  return items;
}

function Pagination({ data, search }: { data: IssueListResponse; search: IssueSearch }) {
  const { page, totalPages, total, pageSize, items } = data;
  const from = (page - 1) * pageSize + 1;
  const to = from + items.length - 1;
  const toPage = (p: number) => ({ ...search, page: p > 1 ? p : undefined });

  return (
    <nav className="pagination" aria-label="Pagination">
      <p className="pagination-summary">
        <strong>
          {from}–{to}
        </strong>{' '}
        of <strong>{total}</strong> {total === 1 ? 'issue' : 'issues'}
      </p>
      {totalPages > 1 && (
        <div className="pagination-pages">
          <StepLink search={toPage(page - 1)} disabled={page <= 1} label="Previous page">
            <ChevronLeft size={16} />
          </StepLink>
          {pageItems(page, totalPages).map((item, i) =>
            item === 'gap' ? (
              <span key={`gap-${i}`} className="page-gap">
                …
              </span>
            ) : (
              // Link marks the current page with aria-current="page" itself (exact search match).
              <Link
                key={item}
                to="/issues"
                activeOptions={EXACT_MATCH}
                search={toPage(item)}
                className="page-btn"
                aria-label={`Page ${item}`}
              >
                {item}
              </Link>
            ),
          )}
          <StepLink search={toPage(page + 1)} disabled={page >= totalPages} label="Next page">
            <ChevronRight size={16} />
          </StepLink>
        </div>
      )}
    </nav>
  );
}

/** Previous/next. When disabled it is not a link at all (a disabled Link to the current page would read as "current"). */
function StepLink({
  search,
  disabled,
  label,
  children,
}: {
  search: IssueSearch;
  disabled: boolean;
  label: string;
  children: ReactNode;
}) {
  if (disabled) {
    return (
      <span className="page-btn is-disabled" aria-disabled="true" aria-label={label} role="link">
        {children}
      </span>
    );
  }
  return (
    <Link
      to="/issues"
      search={search}
      className="page-btn"
      aria-label={label}
      rel={label.startsWith('Next') ? 'next' : 'prev'}
    >
      {children}
    </Link>
  );
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
