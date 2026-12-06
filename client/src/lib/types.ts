export const ISSUE_STATUSES = ['open', 'in_progress', 'closed'] as const;
export const ISSUE_PRIORITIES = ['high', 'medium', 'low'] as const;

export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export type IssuePriority = (typeof ISSUE_PRIORITIES)[number];

export const STATUS_LABEL: Record<IssueStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  closed: 'Closed',
};

export const PRIORITY_LABEL: Record<IssuePriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const LIMITS = { titleMax: 120, descriptionMax: 5000, commentMax: 2000 } as const;

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Issue {
  id: string;
  number: number;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface IssueListResponse {
  items: Issue[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface IssueStats {
  total: number;
  byStatus: Record<IssueStatus, number>;
  openByPriority: Record<IssuePriority, number>;
}

export interface IssueComment {
  id: string;
  issueId: string;
  body: string;
  author: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

export interface IssueInput {
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
}

export const issueKey = (issue: Pick<Issue, 'number'>) => `TRI-${issue.number}`;
