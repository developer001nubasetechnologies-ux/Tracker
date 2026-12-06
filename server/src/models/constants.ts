export const ISSUE_STATUSES = ['open', 'in_progress', 'closed'] as const;
export const ISSUE_PRIORITIES = ['low', 'medium', 'high'] as const;

export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export type IssuePriority = (typeof ISSUE_PRIORITIES)[number];

export const ISSUES_PAGE_SIZE = 10;

export const LIMITS = {
  nameMin: 2,
  nameMax: 60,
  passwordMin: 8,
  passwordMax: 72, // bcrypt only uses the first 72 bytes
  titleMin: 3,
  titleMax: 120,
  descriptionMax: 5000,
  commentMax: 2000,
  searchMax: 100,
} as const;
