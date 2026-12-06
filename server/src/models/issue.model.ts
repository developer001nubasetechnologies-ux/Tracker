import { Schema, model, type HydratedDocument, type InferSchemaType, type Types } from 'mongoose';
import { ISSUE_PRIORITIES, ISSUE_STATUSES, LIMITS } from './constants.js';

const issueSchema = new Schema(
  {
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    number: { type: Number, required: true, min: 1, immutable: true },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [LIMITS.titleMin, `Title must be at least ${LIMITS.titleMin} characters`],
      maxlength: [LIMITS.titleMax, `Title must be at most ${LIMITS.titleMax} characters`],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [LIMITS.descriptionMax, `Description must be at most ${LIMITS.descriptionMax} characters`],
    },
    status: {
      type: String,
      enum: { values: ISSUE_STATUSES, message: 'Status must be open, in_progress or closed' },
      default: 'open',
      required: true,
    },
    priority: {
      type: String,
      enum: { values: ISSUE_PRIORITIES, message: 'Priority must be low, medium or high' },
      default: 'medium',
      required: true,
    },
    /** Denormalised so the list can show it without a join/aggregation per row. */
    commentCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

/**
 * The list query is always:
 *   find({ owner, status: <one or $in all>, priority: <one or $in all> })
 *     .sort({ createdAt: -1, _id: -1 }).skip(n).limit(10)
 *
 * Equality fields first, then the sort keys (ESR rule). Because the route always
 * sends status/priority as point values (an explicit $in when no filter is chosen),
 * MongoDB can "explode" the scan into ≤ 9 index ranges and merge them in sort
 * order — so this single index serves every filter combination with no in-memory
 * sort. `_id` is the tie-breaker that keeps pagination stable.
 */
issueSchema.index(
  { owner: 1, status: 1, priority: 1, createdAt: -1, _id: -1 },
  { name: 'owner_status_priority_createdAt' },
);

/** Friendly numbers are unique per user. */
issueSchema.index({ owner: 1, number: 1 }, { unique: true, name: 'owner_number_unique' });

export type Issue = InferSchemaType<typeof issueSchema>;
export type IssueDocument = HydratedDocument<Issue>;

export const IssueModel = model('Issue', issueSchema);

export function toIssueDto(issue: Issue & { _id: Types.ObjectId }) {
  return {
    id: issue._id.toString(),
    number: issue.number,
    title: issue.title,
    description: issue.description ?? '',
    status: issue.status,
    priority: issue.priority,
    commentCount: issue.commentCount ?? 0,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
  };
}
