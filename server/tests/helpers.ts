import request from 'supertest';
import { expect } from 'vitest';
import { createApp } from '../src/create-app.js';

export const app = createApp();

let counter = 0;

/** Registers a fresh user and returns a supertest agent that keeps the session cookie. */
export async function signedInAgent(name = 'Test User') {
  counter += 1;
  const agent = request.agent(app);
  const email = `user${counter}-${Date.now()}@example.com`;
  const res = await agent.post('/api/auth/register').send({ name, email, password: 'password123' });
  expect(res.status).toBe(201);
  return { agent, user: res.body.user as { id: string; email: string; name: string }, email };
}

export async function createIssue(agent: ReturnType<typeof request.agent>, body: Record<string, unknown> = {}) {
  const res = await agent
    .post('/api/issues')
    .send({ title: 'Something is broken', description: 'Steps to reproduce…', ...body });
  expect(res.status).toBe(201);
  return res.body.issue as {
    id: string;
    number: number;
    title: string;
    status: string;
    priority: string;
    createdAt: string;
  };
}
