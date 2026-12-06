import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, ChevronRight, Link2, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Button, ErrorState, Kbd, Skeleton } from '../../components/ui';
import { isApiError } from '../../lib/api';
import { formatDateTime, plural, timeAgo } from '../../lib/format';
import { useHotkey } from '../../lib/hooks';
import { issueKey } from '../../lib/types';
import { Comments } from './Comments';
import { PriorityMenu, StatusMenu } from './PropertyMenus';
import { forgetIssue, issueDetailQuery, useDeleteIssue } from './queries';

const route = getRouteApi('/_app/issues/$issueId');

export function IssueDetailPage() {
  const { issueId } = route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const issue = useQuery(issueDetailQuery(issueId));
  const deleteIssue = useDeleteIssue();
  const [confirmOpen, setConfirmOpen] = useState(false);

  useHotkey('e', () => void navigate({ to: '/issues/$issueId/edit', params: { issueId } }), issue.isSuccess);

  if (issue.isPending) return <DetailSkeleton />;
  if (issue.isError) return <IssueLoadError error={issue.error} onRetry={() => void issue.refetch()} />;

  const data = issue.data;

  const remove = () =>
    deleteIssue.mutate(data.id, {
      onSuccess: async () => {
        setConfirmOpen(false);
        toast.success(`${issueKey(data)} deleted`);
        await navigate({ to: '/issues' });
        // Now that the page is gone, drop its cache entries (removing earlier would trigger a 404 refetch).
        forgetIssue(queryClient, data.id);
      },
      onError: (error) => toast.error(`Couldn't delete: ${error.message}`),
    });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  return (
    <article className="detail">
      <div className="detail-topbar">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/issues">Issues</Link>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page" className="issue-key">
            {issueKey(data)}
          </span>
        </nav>
        <div className="detail-actions">
          <Button variant="ghost" size="sm" icon={<Link2 size={15} />} onClick={copyLink} aria-label="Copy link" />
          <Link to="/issues/$issueId/edit" params={{ issueId }} className="btn btn-secondary btn-sm">
            <Pencil size={14} /> Edit <Kbd>E</Kbd>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            className="btn-danger-ghost"
            icon={<Trash2 size={14} />}
            onClick={() => setConfirmOpen(true)}
          >
            Delete
          </Button>
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-main">
          <h1 className="detail-title">{data.title}</h1>
          <p className="detail-meta">
            Opened{' '}
            <time dateTime={data.createdAt} title={formatDateTime(data.createdAt)}>
              {timeAgo(data.createdAt)}
            </time>
            {data.updatedAt !== data.createdAt && (
              <>
                {' · '}updated{' '}
                <time dateTime={data.updatedAt} title={formatDateTime(data.updatedAt)}>
                  {timeAgo(data.updatedAt)}
                </time>
              </>
            )}
          </p>

          <section className="description-card" aria-label="Description">
            {data.description ? (
              <p className="description">{data.description}</p>
            ) : (
              <p className="description is-empty">
                No description yet.{' '}
                <Link to="/issues/$issueId/edit" params={{ issueId }}>
                  Add one
                </Link>
              </p>
            )}
          </section>

          <Comments issueId={data.id} />
        </div>

        <aside className="properties" aria-label="Properties">
          <h2 className="properties-title">Properties</h2>
          <dl>
            <div className="prop">
              <dt>Status</dt>
              <dd>
                <StatusMenu issue={data} size="md" />
              </dd>
            </div>
            <div className="prop">
              <dt>Priority</dt>
              <dd>
                <PriorityMenu issue={data} size="md" />
              </dd>
            </div>
            <div className="prop">
              <dt>ID</dt>
              <dd className="issue-key">{issueKey(data)}</dd>
            </div>
            <div className="prop">
              <dt>Created</dt>
              <dd title={formatDateTime(data.createdAt)}>{formatDateTime(data.createdAt)}</dd>
            </div>
            <div className="prop">
              <dt>Updated</dt>
              <dd title={formatDateTime(data.updatedAt)}>{timeAgo(data.updatedAt)}</dd>
            </div>
            <div className="prop">
              <dt>Activity</dt>
              <dd>{plural(data.commentCount, 'comment')}</dd>
            </div>
          </dl>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Delete ${issueKey(data)}?`}
        description={<>“{data.title}” and its comments will be permanently deleted. This can't be undone.</>}
        confirmLabel="Delete issue"
        loading={deleteIssue.isPending}
        onConfirm={remove}
      />
    </article>
  );
}

/** 404 (missing or someone else's issue) gets a friendly page; anything else gets a retry. */
export function IssueLoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  if (isApiError(error) && error.status === 404) {
    return (
      <div className="center-panel">
        <p className="eyebrow">404</p>
        <h1>Issue not found</h1>
        <p className="muted">It may have been deleted, or the link is wrong.</p>
        <Link to="/issues" className="btn btn-primary btn-md">
          <ArrowLeft size={15} /> Back to issues
        </Link>
      </div>
    );
  }
  return (
    <div className="center-panel">
      <ErrorState title="Couldn't load this issue" error={error} onRetry={onRetry} />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="detail" aria-busy="true" aria-label="Loading issue">
      <div className="detail-topbar">
        <Skeleton width={140} />
        <Skeleton width={180} height={28} />
      </div>
      <div className="detail-grid">
        <div className="detail-main">
          <Skeleton width="70%" height={30} />
          <Skeleton width={220} />
          <div className="description-card">
            <Skeleton width="95%" />
            <Skeleton width="88%" />
            <Skeleton width="60%" />
          </div>
        </div>
        <div className="properties">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} width="100%" height={22} />
          ))}
        </div>
      </div>
    </div>
  );
}
