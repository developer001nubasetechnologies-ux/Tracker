import clsx from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { PriorityIcon, StatusIcon } from '../../components/icons';
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  PRIORITY_LABEL,
  STATUS_LABEL,
  issueKey,
  type Issue,
  type IssuePriority,
  type IssueStatus,
} from '../../lib/types';
import { useQuickUpdateIssue } from './queries';

type MenuProps = { issue: Issue; pending?: boolean; size?: 'sm' | 'md' };

/** Status pill that opens a menu; picking a value applies it optimistically. */
export function StatusMenu({ issue, pending, size = 'sm' }: MenuProps) {
  const quickUpdate = useQuickUpdateIssue();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          className={clsx('pill', `pill-${size}`, pending && 'is-pending')}
          data-status={issue.status}
          aria-label={`Status: ${STATUS_LABEL[issue.status]}. Change status of ${issueKey(issue)}`}
        >
          <StatusIcon status={issue.status} size={14} />
          <span>{STATUS_LABEL[issue.status]}</span>
          <ChevronDown size={13} className="pill-chevron" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="start" sideOffset={6}>
          <DropdownMenu.Label className="menu-label">Change status</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={issue.status}
            onValueChange={(value) => {
              const status = value as IssueStatus;
              if (status !== issue.status) quickUpdate.mutate({ issue, patch: { status } });
            }}
          >
            {ISSUE_STATUSES.map((status) => (
              <DropdownMenu.RadioItem key={status} value={status} className="menu-item">
                <StatusIcon status={status} size={15} />
                {STATUS_LABEL[status]}
                <DropdownMenu.ItemIndicator className="menu-check">
                  <Check size={14} />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function PriorityMenu({ issue, pending, size = 'sm' }: MenuProps) {
  const quickUpdate = useQuickUpdateIssue();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          className={clsx('pill pill-plain', `pill-${size}`, pending && 'is-pending')}
          data-priority={issue.priority}
          aria-label={`Priority: ${PRIORITY_LABEL[issue.priority]}. Change priority of ${issueKey(issue)}`}
        >
          <PriorityIcon priority={issue.priority} size={14} />
          <span>{PRIORITY_LABEL[issue.priority]}</span>
          <ChevronDown size={13} className="pill-chevron" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="start" sideOffset={6}>
          <DropdownMenu.Label className="menu-label">Change priority</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={issue.priority}
            onValueChange={(value) => {
              const priority = value as IssuePriority;
              if (priority !== issue.priority) quickUpdate.mutate({ issue, patch: { priority } });
            }}
          >
            {ISSUE_PRIORITIES.map((priority) => (
              <DropdownMenu.RadioItem key={priority} value={priority} className="menu-item">
                <PriorityIcon priority={priority} size={15} />
                {PRIORITY_LABEL[priority]}
                <DropdownMenu.ItemIndicator className="menu-check">
                  <Check size={14} />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Read-only priority badge for the table. */
export function PriorityBadge({ priority }: { priority: IssuePriority }) {
  return (
    <span className="priority-badge" data-priority={priority}>
      <PriorityIcon priority={priority} size={14} />
      <span>{PRIORITY_LABEL[priority]}</span>
    </span>
  );
}
