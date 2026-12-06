import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { MessageSquare, Trash2 } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Avatar, Button, ErrorState, Kbd, Skeleton } from '../../components/ui';
import { formatDateTime, timeAgo } from '../../lib/format';
import { modKey } from '../../lib/hooks';
import { useServerErrors } from '../../lib/useServerErrors';
import { LIMITS } from '../../lib/types';
import { issueCommentsQuery, useAddComment, useDeleteComment } from './queries';

const appRoute = getRouteApi('/_app');

export function Comments({ issueId }: { issueId: string }) {
  const { user } = appRoute.useRouteContext();
  const comments = useQuery(issueCommentsQuery(issueId));
  const addComment = useAddComment(issueId);
  const deleteComment = useDeleteComment(issueId);
  const [body, setBody] = useState('');
  const { fieldErrors, formError, dismiss } = useServerErrors(addComment.error);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    addComment.mutate(body, { onSuccess: () => setBody('') });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit();
  };

  const error = fieldErrors.body?.[0] ?? formError;

  return (
    <section className="comments" aria-labelledby="comments-title">
      <h2 id="comments-title" className="section-title">
        <MessageSquare size={16} aria-hidden="true" /> Activity
        {comments.data && comments.data.length > 0 && <span className="count-badge">{comments.data.length}</span>}
      </h2>

      {comments.isPending ? (
        <div className="comment-list">
          {[0, 1].map((i) => (
            <div className="comment" key={i}>
              <Skeleton width={30} height={30} className="skeleton-round" />
              <div className="comment-bubble">
                <Skeleton width="30%" />
                <Skeleton width="80%" />
              </div>
            </div>
          ))}
        </div>
      ) : comments.isError ? (
        <ErrorState title="Couldn't load comments" error={comments.error} onRetry={() => void comments.refetch()} />
      ) : comments.data.length === 0 ? (
        <p className="comments-empty">No comments yet. Notes, findings and decisions go here.</p>
      ) : (
        <ol className="comment-list">
          {comments.data.map((comment) => (
            <li className="comment" key={comment.id}>
              <Avatar name={comment.author.name} />
              <div className="comment-bubble">
                <header className="comment-head">
                  <strong>{comment.author.name}</strong>
                  <time dateTime={comment.createdAt} title={formatDateTime(comment.createdAt)}>
                    {timeAgo(comment.createdAt)}
                  </time>
                  {comment.author.id === user.id && (
                    <button
                      className="btn btn-ghost btn-sm btn-icon comment-delete"
                      aria-label="Delete comment"
                      disabled={deleteComment.isPending && deleteComment.variables === comment.id}
                      onClick={() =>
                        deleteComment.mutate(comment.id, {
                          onError: (e) => toast.error(`Couldn't delete comment: ${e.message}`),
                        })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </header>
                <p className="comment-body">{comment.body}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      <form className="composer" onSubmit={submit} noValidate>
        <Avatar name={user.name} />
        <div className="composer-box" data-invalid={error ? true : undefined}>
          <label htmlFor="new-comment" className="sr-only">
            Add a comment
          </label>
          <textarea
            id="new-comment"
            className="composer-input"
            placeholder="Leave a comment…"
            rows={2}
            maxLength={LIMITS.commentMax + 100}
            value={body}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'comment-error' : undefined}
            onChange={(e) => {
              setBody(e.target.value);
              dismiss('body');
            }}
            onKeyDown={onKeyDown}
          />
          <div className="composer-footer">
            {error ? (
              <span className="field-error" id="comment-error" role="alert">
                {error}
              </span>
            ) : (
              <span className="form-shortcut">
                <Kbd>{modKey}</Kbd> + <Kbd>Enter</Kbd> to send
              </span>
            )}
            <Button type="submit" variant="primary" size="sm" loading={addComment.isPending}>
              Comment
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}
