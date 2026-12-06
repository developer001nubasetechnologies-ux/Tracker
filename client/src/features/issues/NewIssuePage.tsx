import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { issueKey } from '../../lib/types';
import { IssueForm } from './IssueForm';
import { useCreateIssue } from './queries';

export function NewIssuePage() {
  const navigate = useNavigate();
  const router = useRouter();
  const createIssue = useCreateIssue();

  return (
    <div className="form-page">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/issues">Issues</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">New issue</span>
      </nav>
      <header className="page-header compact">
        <div>
          <h1>New issue</h1>
          <p className="page-sub">Give it a clear title — you can always add detail later.</p>
        </div>
      </header>

      <div className="form-card">
        <IssueForm
          initial={{ title: '', description: '', status: 'open', priority: 'medium' }}
          submitLabel="Create issue"
          pending={createIssue.isPending}
          error={createIssue.error}
          onCancel={() => router.history.back()}
          onSubmit={(values) =>
            createIssue.mutate(values, {
              onSuccess: (issue) => {
                toast.success(`${issueKey(issue)} created`, { description: issue.title });
                void navigate({ to: '/issues/$issueId', params: { issueId: issue.id } });
              },
            })
          }
        />
      </div>
    </div>
  );
}
