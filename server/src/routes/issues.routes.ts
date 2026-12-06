import { Router, type Request } from 'express';
import { Types } from 'mongoose';
import { notFound, unauthorized } from '../lib/http-error.js';
import { isObjectId, parse } from '../lib/validate.js';
import { currentUserId } from '../middleware/auth.js';
import { CommentModel, toCommentDto } from '../models/comment.model.js';
import { ISSUE_PRIORITIES, ISSUE_STATUSES, ISSUES_PAGE_SIZE } from '../models/constants.js';
import { IssueModel, toIssueDto } from '../models/issue.model.js';
import { UserModel } from '../models/user.model.js';
import {
  createCommentSchema,
  createIssueSchema,
  listIssuesQuerySchema,
  updateIssueSchema,
} from '../schemas/issue.schema.js';

export const issuesRouter = Router();

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Every lookup is scoped by owner. An issue that belongs to someone else is
 * indistinguishable from one that does not exist → 404, never 403, so ids
 * cannot be probed.
 */
async function findOwnedIssue(req: Request) {
  const id = req.params.id;
  if (!isObjectId(id)) throw notFound('Issue');

  const issue = await IssueModel.findOne({ _id: id, owner: currentUserId(req) });
  if (!issue) throw notFound('Issue');
  return issue;
}

/* ---------------------------------------------------------------- list ---- */

issuesRouter.get('/', async (req, res) => {
  const query = parse(listIssuesQuerySchema, req.query);
  const owner = new Types.ObjectId(currentUserId(req));

  // Status/priority are always point values (one value or $in all values) so the
  // compound index can serve the sort for every filter combination. See issue.model.ts.
  const filter = {
    owner,
    status: query.status ?? { $in: [...ISSUE_STATUSES] },
    priority: query.priority ?? { $in: [...ISSUE_PRIORITIES] },
    ...(query.q ? { title: { $regex: escapeRegex(query.q), $options: 'i' } } : {}),
  };

  const [items, total] = await Promise.all([
    IssueModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * ISSUES_PAGE_SIZE)
      .limit(ISSUES_PAGE_SIZE)
      .lean(),
    IssueModel.countDocuments(filter),
  ]);

  res.json({
    items: items.map(toIssueDto),
    page: query.page,
    pageSize: ISSUES_PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / ISSUES_PAGE_SIZE)),
  });
});

/* --------------------------------------------------------------- stats ---- */

issuesRouter.get('/stats', async (req, res) => {
  const owner = new Types.ObjectId(currentUserId(req));

  const [result] = await IssueModel.aggregate<{
    byStatus: { _id: string; count: number }[];
    byPriority: { _id: string; count: number }[];
  }>([
    { $match: { owner } },
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [{ $match: { status: { $ne: 'closed' } } }, { $group: { _id: '$priority', count: { $sum: 1 } } }],
      },
    },
  ]);

  const count = (rows: { _id: string; count: number }[] | undefined, key: string) =>
    rows?.find((row) => row._id === key)?.count ?? 0;

  const byStatus = Object.fromEntries(ISSUE_STATUSES.map((s) => [s, count(result?.byStatus, s)]));
  const openByPriority = Object.fromEntries(ISSUE_PRIORITIES.map((p) => [p, count(result?.byPriority, p)]));

  res.json({
    total: Object.values(byStatus).reduce((sum, n) => sum + n, 0),
    byStatus,
    openByPriority,
  });
});

/* -------------------------------------------------------------- create ---- */

issuesRouter.post('/', async (req, res) => {
  const input = parse(createIssueSchema, req.body ?? {});
  const userId = currentUserId(req);

  // Atomic per-user counter → friendly, gap-free-ish numbers (TRI-1, TRI-2…).
  const counter = await UserModel.findByIdAndUpdate(
    userId,
    { $inc: { issueCounter: 1 } },
    { returnDocument: 'after', projection: { issueCounter: 1 } },
  ).lean();
  if (!counter) throw unauthorized('Your account no longer exists');

  const issue = await IssueModel.create({ ...input, owner: userId, number: counter.issueCounter });
  res.status(201).json({ issue: toIssueDto(issue.toObject()) });
});

/* ---------------------------------------------------------------- read ---- */

issuesRouter.get('/:id', async (req, res) => {
  const issue = await findOwnedIssue(req);
  res.json({ issue: toIssueDto(issue.toObject()) });
});

/* -------------------------------------------------------------- update ---- */

issuesRouter.patch('/:id', async (req, res) => {
  const patch = parse(updateIssueSchema, req.body ?? {});
  const issue = await findOwnedIssue(req);

  // Only assign the keys that were sent; save() runs the schema validators again.
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) issue.set(key, value);
  }
  await issue.save();

  res.json({ issue: toIssueDto(issue.toObject()) });
});

/* -------------------------------------------------------------- delete ---- */

issuesRouter.delete('/:id', async (req, res) => {
  const issue = await findOwnedIssue(req);
  await Promise.all([issue.deleteOne(), CommentModel.deleteMany({ issue: issue._id })]);
  res.status(204).end();
});

/* ------------------------------------------------------------ comments ---- */

issuesRouter.get('/:id/comments', async (req, res) => {
  const issue = await findOwnedIssue(req);
  const comments = await CommentModel.find({ issue: issue._id })
    .sort({ createdAt: 1, _id: 1 })
    .populate<{ author: { _id: Types.ObjectId; name: string } }>('author', 'name')
    .lean();

  res.json({ items: comments.map(toCommentDto) });
});

issuesRouter.post('/:id/comments', async (req, res) => {
  const input = parse(createCommentSchema, req.body ?? {});
  const issue = await findOwnedIssue(req);

  const comment = await CommentModel.create({
    issue: issue._id,
    author: currentUserId(req),
    body: input.body,
  });
  // Counter bump should not count as "editing" the issue, so leave updatedAt alone.
  await IssueModel.updateOne({ _id: issue._id }, { $inc: { commentCount: 1 } }, { timestamps: false });

  const populated = await comment.populate<{ author: { _id: Types.ObjectId; name: string } }>('author', 'name');
  res.status(201).json({ comment: toCommentDto(populated.toObject()) });
});

issuesRouter.delete('/:id/comments/:commentId', async (req, res) => {
  const issue = await findOwnedIssue(req);
  const { commentId } = req.params;
  if (!isObjectId(commentId)) throw notFound('Comment');

  const deleted = await CommentModel.findOneAndDelete({
    _id: commentId,
    issue: issue._id,
    author: currentUserId(req),
  });
  if (!deleted) throw notFound('Comment');

  await IssueModel.updateOne(
    { _id: issue._id, commentCount: { $gt: 0 } },
    { $inc: { commentCount: -1 } },
    { timestamps: false },
  );
  res.status(204).end();
});
