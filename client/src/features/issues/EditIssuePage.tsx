import { useQuery } from '@tanstack/react-query';
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '../../components/ui';
import { issueKey, type IssueInput } from '../../lib/types';
import { IssueForm } from './IssueForm';
import { IssueLoadError } from './IssueDetailPage';
import { issueDetailQuery, useUpdateIssue } from './queries';

const route = getRouteApi('/_app/issues/$issueId/edit');

export function EditIssuePage() {
  const { issueId } = route.useParams();
  const navigate = useNavigate();
  const issue = useQuery(issueDetailQuery(issueId));
  const updateIssue = useUpdateIssue();

  const backToIssue = () => void navigate({ to: '/issues/$issueId', params: { issueId } });

  if (issue.isPending) {
    return (
      <div className="form-page">
        <Skeleton width={160} />
        <div className="form-card skeleton-form">
          <Skeleton width="40%" />
          <Skeleton width="100%" height={44} />
          <Skeleton width="100%" height={150} />
        </div>
      </div>
    );
  }
  if (issue.isError) return <IssueLoadError error={issue.error} onRetry={() => void issue.refetch()} />;

  const current = issue.data;

  return (
    <div className="form-page">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/issues">Issues</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <Link to="/issues/$issueId" params={{ issueId }}>
          {issueKey(current)}
        </Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">Edit</span>
      </nav>
      <header className="page-header compact">
        <div>
          <h1>Edit {issueKey(current)}</h1>
          <p className="page-sub">Changes are saved for you only — issues are private to your account.</p>
        </div>
      </header>

      <div className="form-card">
        <IssueForm
          // Remount if a background refetch brings newer data before the user starts typing.
          key={current.updatedAt}
          initial={{
            title: current.title,
            description: current.description,
            status: current.status,
            priority: current.priority,
          }}
          submitLabel="Save changes"
          pending={updateIssue.isPending}
          error={updateIssue.error}
          onCancel={backToIssue}
          onSubmit={(values) => {
            // Send only what changed (PATCH semantics).
            const changes = Object.fromEntries(
              Object.entries(values).filter(([key, value]) => current[key as keyof IssueInput] !== value),
            ) as Partial<IssueInput>;

            if (Object.keys(changes).length === 0) return backToIssue();

            updateIssue.mutate(
              { id: issueId, input: changes },
              {
                onSuccess: () => {
                  toast.success('Changes saved');
                  backToIssue();
                },
              },
            );
          }}
        />
      </div>
    </div>
  );
}
