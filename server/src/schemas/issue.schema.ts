import { z } from 'zod';
import { ISSUE_PRIORITIES, ISSUE_STATUSES, LIMITS } from '../models/constants.js';

const title = z
  .string({ error: 'Title is required' })
  .trim()
  .min(LIMITS.titleMin, `Title must be at least ${LIMITS.titleMin} characters`)
  .max(LIMITS.titleMax, `Title must be at most ${LIMITS.titleMax} characters`);

const description = z
  .string({ error: 'Description must be text' })
  .trim()
  .max(LIMITS.descriptionMax, `Description must be at most ${LIMITS.descriptionMax} characters`);

const status = z.enum(ISSUE_STATUSES, { error: 'Status must be open, in_progress or closed' });
const priority = z.enum(ISSUE_PRIORITIES, { error: 'Priority must be low, medium or high' });

export const createIssueSchema = z.object({
  title,
  description: description.default(''),
  status: status.default('open'),
  priority: priority.default('medium'),
});

export const updateIssueSchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    status: status.optional(),
    priority: priority.optional(),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
    error: 'Send at least one field to update',
  });

/** Treat `?status=` the same as no status at all. */
const optionalParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

export const listIssuesQuerySchema = z.object({
  status: optionalParam(status),
  priority: optionalParam(priority),
  q: optionalParam(z.string().trim().max(LIMITS.searchMax, 'Search is too long')),
  page: z.coerce
    .number({ error: 'Page must be a number' })
    .int('Page must be a whole number')
    .min(1, 'Page must be 1 or more')
    .max(100_000)
    .default(1),
});

export const createCommentSchema = z.object({
  body: z
    .string({ error: 'Comment cannot be empty' })
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(LIMITS.commentMax, `Comment must be at most ${LIMITS.commentMax} characters`),
});

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
export type ListIssuesQuery = z.infer<typeof listIssuesQuerySchema>;
