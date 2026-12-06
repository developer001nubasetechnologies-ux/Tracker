import { useMutationState } from '@tanstack/react-query';
import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table';
import { Link, useNavigate } from '@tanstack/react-router';
import clsx from 'clsx';
import { MessageSquare, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useMemo, useState, type MouseEvent } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Skeleton } from '../../components/ui';
import { formatDateTime, timeAgo } from '../../lib/format';
import { issueKey, type Issue } from '../../lib/types';
import { PriorityBadge, StatusMenu } from './PropertyMenus';
import { issueKeys, useDeleteIssue } from './queries';

type ColumnMeta = { className?: string };

// TanStack Table v9: features and columns live at module scope so they are stable across renders.
const features = tableFeatures({ columnMeta: {} as ColumnMeta });
const column = createColumnHelper<typeof features, Issue>();

/**
 * Ids of issues with a quick status/priority update in flight, so their pills can pulse.
 * Reads the mutation cache, so it works no matter which component started the mutation.
 */
function usePendingIssueIds() {
  const ids = useMutationState({
    filters: { mutationKey: [...issueKeys.all, 'quick-update'], status: 'pending' },
    select: (mutation) => (mutation.state.variables as { issue: Issue } | undefined)?.issue.id,
  });
  return useMemo(() => new Set(ids), [ids]);
}

export function IssueTable({ issues }: { issues: Issue[] }) {
  const navigate = useNavigate();
  const pendingIds = usePendingIssueIds();
  const [toDelete, setToDelete] = useState<Issue | null>(null);
  const deleteIssue = useDeleteIssue();

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor('number', {
          header: 'ID',
          meta: { className: 'col-key' },
          cell: (info) => <span className="issue-key">{issueKey(info.row.original)}</span>,
        }),
        column.accessor('title', {
          header: 'Title',
          meta: { className: 'col-title' },
          cell: (info) => {
            const issue = info.row.original;
            return (
              <div className="title-cell">
                <Link to="/issues/$issueId" params={{ issueId: issue.id }} className="title-link">
                  {issue.title}
                </Link>
                {issue.description && <span className="title-desc">{issue.description}</span>}
              </div>
            );
          },
        }),
        column.accessor('status', {
          header: 'Status',
          meta: { className: 'col-status' },
          cell: (info) => <StatusMenu issue={info.row.original} pending={pendingIds.has(info.row.original.id)} />,
        }),
        column.accessor('priority', {
          header: 'Priority',
          meta: { className: 'col-priority' },
          cell: (info) => <PriorityBadge priority={info.getValue()} />,
        }),
        column.accessor('commentCount', {
          header: () => <MessageSquare size={14} aria-label="Comments" />,
          meta: { className: 'col-comments' },
          cell: (info) =>
            info.getValue() > 0 ? (
              <span className="comment-count" title={`${info.getValue()} comments`}>
                <MessageSquare size={13} aria-hidden="true" />
                {info.getValue()}
              </span>
            ) : null,
        }),
        column.accessor('createdAt', {
          header: 'Created',
          meta: { className: 'col-created' },
          cell: (info) => (
            <time dateTime={info.getValue()} title={formatDateTime(info.getValue())} className="muted">
              {timeAgo(info.getValue())}
            </time>
          ),
        }),
        column.display({
          id: 'actions',
          header: () => <span className="sr-only">Actions</span>,
          meta: { className: 'col-actions' },
          cell: (info) => <RowActions issue={info.row.original} onDelete={setToDelete} />,
        }),
      ]),
    [pendingIds],
  );

  const table = useTable({ features, columns, data: issues, getRowId: (issue) => issue.id });

  /** Clicking anywhere on a row opens it, except on interactive elements (or inside portalled menus). */
  const openRow = (event: MouseEvent<HTMLTableRowElement>, issue: Issue) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target)) return;
    if (target.closest('a, button, input, [role="menu"], [role^="menuitem"]')) return;
    if (window.getSelection()?.toString()) return; // let people select text
    void navigate({ to: '/issues/$issueId', params: { issueId: issue.id } });
  };

  return (
    <>
      <table className="issue-table">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id} className={header.column.columnDef.meta?.className} scope="col">
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              onClick={(event) => openRow(event, row.original)}
              data-status={row.original.status}
              className={clsx(pendingIds.has(row.original.id) && 'is-pending')}
            >
              {row.getAllCells().map((cell) => (
                <td key={cell.id} className={cell.column.columnDef.meta?.className}>
                  <table.FlexRender cell={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete ${toDelete ? issueKey(toDelete) : 'issue'}?`}
        description={<>“{toDelete?.title}” and its comments will be permanently deleted. This can't be undone.</>}
        confirmLabel="Delete issue"
        loading={deleteIssue.isPending}
        onConfirm={() => {
          if (!toDelete) return;
          deleteIssue.mutate(toDelete.id, {
            onSuccess: () => {
              toast.success(`${issueKey(toDelete)} deleted`);
              setToDelete(null);
            },
            onError: (error) => toast.error(`Couldn't delete: ${error.message}`),
          });
        }}
      />
    </>
  );
}

function RowActions({ issue, onDelete }: { issue: Issue; onDelete: (issue: Issue) => void }) {
  const navigate = useNavigate();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className="btn btn-ghost btn-sm btn-icon row-actions" aria-label={`Actions for ${issueKey(issue)}`}>
          <MoreHorizontal size={16} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="end" sideOffset={4}>
          <DropdownMenu.Item
            className="menu-item"
            onSelect={() => void navigate({ to: '/issues/$issueId/edit', params: { issueId: issue.id } })}
          >
            <Pencil size={14} /> Edit
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="menu-sep" />
          <DropdownMenu.Item className="menu-item menu-item-danger" onSelect={() => onDelete(issue)}>
            <Trash2 size={14} /> Delete
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Skeleton rows shaped like the real table, shown on the very first load. */
export function IssueTableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <table className="issue-table" aria-busy="true" aria-label="Loading issues">
      <thead>
        <tr>
          <th className="col-key">ID</th>
          <th className="col-title">Title</th>
          <th className="col-status">Status</th>
          <th className="col-priority">Priority</th>
          <th className="col-comments" />
          <th className="col-created">Created</th>
          <th className="col-actions" />
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, i) => (
          <tr key={i} className="skeleton-row">
            <td className="col-key">
              <Skeleton width={44} />
            </td>
            <td className="col-title">
              <Skeleton width={`${55 + ((i * 17) % 35)}%`} height={13} />
              <Skeleton width={`${35 + ((i * 23) % 30)}%`} height={10} className="skeleton-sub" />
            </td>
            <td className="col-status">
              <Skeleton width={92} height={24} className="skeleton-pill" />
            </td>
            <td className="col-priority">
              <Skeleton width={64} />
            </td>
            <td className="col-comments" />
            <td className="col-created">
              <Skeleton width={70} />
            </td>
            <td className="col-actions" />
          </tr>
        ))}
      </tbody>
    </table>
  );
}
