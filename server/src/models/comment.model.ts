import { Schema, model, type InferSchemaType } from 'mongoose';
import { LIMITS } from './constants.js';

const commentSchema = new Schema(
  {
    issue: { type: Schema.Types.ObjectId, ref: 'Issue', required: true, immutable: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    body: {
      type: String,
      required: [true, 'Comment cannot be empty'],
      trim: true,
      minlength: [1, 'Comment cannot be empty'],
      maxlength: [LIMITS.commentMax, `Comment must be at most ${LIMITS.commentMax} characters`],
    },
  },
  { timestamps: true },
);

// Comments are always read per issue, oldest first.
commentSchema.index({ issue: 1, createdAt: 1 }, { name: 'issue_createdAt' });

export type Comment = InferSchemaType<typeof commentSchema>;

export const CommentModel = model('Comment', commentSchema);

type Stringable = { toString(): string };

/** Accepts a lean or hydrated comment whose `author` may or may not be populated. */
export function toCommentDto(comment: {
  _id: Stringable;
  issue: Stringable;
  body: string;
  author: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  const populated = comment.author as { _id?: Stringable; name?: unknown } | null;
  const author =
    populated && typeof populated.name === 'string' && populated._id
      ? { id: populated._id.toString(), name: populated.name }
      : { id: String(comment.author), name: 'Unknown' };

  return {
    id: comment._id.toString(),
    issueId: comment.issue.toString(),
    body: comment.body,
    author,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };
}
