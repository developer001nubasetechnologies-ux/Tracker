import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { IssueModel } from '../src/models/issue.model.js';
import { app, createIssue, signedInAgent } from './helpers.js';

describe('issues API', () => {
  it('returns 401 for every issue route when not signed in', async () => {
    const id = '64b7f0f0f0f0f0f0f0f0f0f0';
    const anonymous = request(app);

    for (const res of [
      await anonymous.get('/api/issues'),
      await anonymous.post('/api/issues').send({ title: 'Hello world' }),
      await anonymous.get(`/api/issues/${id}`),
      await anonymous.patch(`/api/issues/${id}`).send({ status: 'closed' }),
      await anonymous.delete(`/api/issues/${id}`),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    }
  });

  it('creates an issue with defaults and per-user numbers', async () => {
    const { agent } = await signedInAgent();

    const first = await createIssue(agent, { title: '  Login page crashes  ' });
    expect(first).toMatchObject({ number: 1, title: 'Login page crashes', status: 'open', priority: 'medium' });

    const second = await createIssue(agent, { title: 'Second one', priority: 'high' });
    expect(second.number).toBe(2);
  });

  it('returns 400 with field errors for an invalid issue', async () => {
    const { agent } = await signedInAgent();

    const res = await agent
      .post('/api/issues')
      .send({ title: 'no', status: 'done', priority: 'urgent', owner: '64b7f0f0f0f0f0f0f0f0f0f0' });

    expect(res.status).toBe(400);
    expect(res.body.fieldErrors).toEqual({
      title: ['Title must be at least 3 characters'],
      status: ['Status must be open, in_progress or closed'],
      priority: ['Priority must be low, medium or high'],
    });

    const emptyPatch = await agent.patch(`/api/issues/${(await createIssue(agent)).id}`).send({});
    expect(emptyPatch.status).toBe(400);
    expect(emptyPatch.body.message).toBe('Send at least one field to update');
  });

  it('views, edits and deletes an issue', async () => {
    const { agent } = await signedInAgent();
    const issue = await createIssue(agent);

    const view = await agent.get(`/api/issues/${issue.id}`);
    expect(view.status).toBe(200);
    expect(view.body.issue.title).toBe('Something is broken');

    const edit = await agent
      .patch(`/api/issues/${issue.id}`)
      .send({ title: 'Something is very broken', status: 'in_progress', priority: 'high' });
    expect(edit.status).toBe(200);
    expect(edit.body.issue).toMatchObject({
      title: 'Something is very broken',
      status: 'in_progress',
      priority: 'high',
      description: 'Steps to reproduce…',
    });

    await agent.delete(`/api/issues/${issue.id}`).expect(204);
    await agent.get(`/api/issues/${issue.id}`).expect(404);
  });

  it('lists newest first, 10 per page, with status and priority filters', async () => {
    const { agent } = await signedInAgent();

    // 12 issues: alternating statuses, with distinct creation times.
    const base = Date.now() - 60_000;
    for (let i = 1; i <= 12; i++) {
      const issue = await createIssue(agent, {
        title: `Issue number ${i}`,
        status: i % 3 === 0 ? 'closed' : 'open',
        priority: i <= 4 ? 'high' : 'low',
      });
      await IssueModel.updateOne({ _id: issue.id }, { createdAt: new Date(base + i * 1000) }, { timestamps: false });
    }

    const page1 = await agent.get('/api/issues');
    expect(page1.status).toBe(200);
    expect(page1.body).toMatchObject({ page: 1, pageSize: 10, total: 12, totalPages: 2 });
    expect(page1.body.items).toHaveLength(10);
    expect(page1.body.items[0].title).toBe('Issue number 12');
    expect(page1.body.items[9].title).toBe('Issue number 3');

    const page2 = await agent.get('/api/issues?page=2');
    expect(page2.body.items.map((i: { title: string }) => i.title)).toEqual(['Issue number 2', 'Issue number 1']);

    const closed = await agent.get('/api/issues?status=closed');
    expect(closed.body.total).toBe(4);
    expect(closed.body.items.every((i: { status: string }) => i.status === 'closed')).toBe(true);

    const highOpen = await agent.get('/api/issues?status=open&priority=high');
    expect(highOpen.body.items.map((i: { title: string }) => i.title)).toEqual([
      'Issue number 4',
      'Issue number 2',
      'Issue number 1',
    ]);

    const search = await agent.get('/api/issues?q=number 1');
    expect(search.body.total).toBe(4); // 1, 10, 11, 12

    const invalid = await agent.get('/api/issues?status=done&page=0');
    expect(invalid.status).toBe(400);
    expect(Object.keys(invalid.body.fieldErrors).sort()).toEqual(['page', 'status']);
  });

  it('serves the list query from the compound index without an in-memory sort', async () => {
    const { user } = await signedInAgent();
    const statuses = ['open', 'in_progress', 'closed'] as const;
    const priorities = ['low', 'medium', 'high'] as const;

    // The planner only shows its real preference once there is data to choose on
    // (with 1–2 documents every plan ties), so insert a realistic amount.
    await IssueModel.insertMany(
      Array.from({ length: 60 }, (_, i) => ({
        owner: user.id,
        number: i + 1,
        title: `Seeded issue ${i + 1}`,
        status: statuses[i % 3],
        priority: priorities[Math.floor(i / 3) % 3],
        createdAt: new Date(Date.now() - i * 60_000),
      })),
    );

    for (const filter of [
      { status: { $in: [...statuses] }, priority: { $in: [...priorities] } }, // no filters (what the route sends)
      { status: 'open', priority: { $in: [...priorities] } },
      { status: { $in: [...statuses] }, priority: 'high' },
      { status: 'open', priority: 'high' },
    ]) {
      const explain = (await IssueModel.find({ owner: user.id, ...filter } as Record<string, unknown>)
        .sort({ createdAt: -1, _id: -1 })
        .skip(10)
        .limit(10)
        .explain('queryPlanner')) as unknown as { queryPlanner: { winningPlan: Record<string, unknown> } };

      const winning = explain.queryPlanner.winningPlan;
      const plan = JSON.stringify(winning.queryPlan ?? winning); // SBE nests the classic plan under queryPlan

      expect(plan).toContain('owner_status_priority_createdAt');
      expect(plan).not.toMatch(/"stage":"SORT"/); // SORT_MERGE is fine; a blocking SORT is not
      expect(plan).not.toContain('COLLSCAN');
    }
  });
});

describe('access control', () => {
  it("does not let a user read, change or delete another user's issue (404)", async () => {
    const alice = await signedInAgent('Alice');
    const bob = await signedInAgent('Bob');
    const issue = await createIssue(alice.agent, { title: "Alice's private issue" });

    const read = await bob.agent.get(`/api/issues/${issue.id}`);
    expect(read.status).toBe(404);
    expect(read.body).toEqual({ code: 'NOT_FOUND', message: 'Issue not found' });

    await bob.agent.patch(`/api/issues/${issue.id}`).send({ status: 'closed' }).expect(404);
    await bob.agent.delete(`/api/issues/${issue.id}`).expect(404);
    await bob.agent.get(`/api/issues/${issue.id}/comments`).expect(404);
    await bob.agent.post(`/api/issues/${issue.id}/comments`).send({ body: 'hi' }).expect(404);

    const bobsList = await bob.agent.get('/api/issues');
    expect(bobsList.body.total).toBe(0);

    // Alice's issue is untouched.
    const stillThere = await alice.agent.get(`/api/issues/${issue.id}`);
    expect(stillThere.status).toBe(200);
    expect(stillThere.body.issue.status).toBe('open');
  });

  it('returns 404 (not 500) for malformed ids', async () => {
    const { agent } = await signedInAgent();
    await agent.get('/api/issues/not-an-id').expect(404);
    await agent.get('/api/issues/123456789012').expect(404); // 12 chars: valid for mongoose, not for us
  });
});

describe('comments', () => {
  it('adds, lists and deletes comments and keeps the count in sync', async () => {
    const { agent, user } = await signedInAgent('Commenter');
    const issue = await createIssue(agent);

    const invalid = await agent.post(`/api/issues/${issue.id}/comments`).send({ body: '   ' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.fieldErrors.body).toEqual(['Comment cannot be empty']);

    const created = await agent.post(`/api/issues/${issue.id}/comments`).send({ body: 'Looking into it' });
    expect(created.status).toBe(201);
    expect(created.body.comment).toMatchObject({ body: 'Looking into it', author: { id: user.id, name: 'Commenter' } });

    const list = await agent.get(`/api/issues/${issue.id}/comments`);
    expect(list.body.items).toHaveLength(1);
    expect((await agent.get(`/api/issues/${issue.id}`)).body.issue.commentCount).toBe(1);

    await agent.delete(`/api/issues/${issue.id}/comments/${created.body.comment.id}`).expect(204);
    expect((await agent.get(`/api/issues/${issue.id}`)).body.issue.commentCount).toBe(0);
  });
});

describe('stats', () => {
  it('counts issues by status for the signed-in user only', async () => {
    const alice = await signedInAgent();
    const bob = await signedInAgent();
    await createIssue(alice.agent, { status: 'open', priority: 'high' });
    await createIssue(alice.agent, { status: 'in_progress', priority: 'high' });
    await createIssue(alice.agent, { status: 'closed' });
    await createIssue(bob.agent, { status: 'open' });

    const res = await alice.agent.get('/api/issues/stats');
    expect(res.body).toEqual({
      total: 3,
      byStatus: { open: 1, in_progress: 1, closed: 1 },
      // Only status "open", matching the sidebar's ?status=open&priority=… links.
      openByPriority: { low: 0, medium: 0, high: 1 },
    });
  });
});
