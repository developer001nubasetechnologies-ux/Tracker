import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { UserModel } from '../src/models/user.model.js';
import { app } from './helpers.js';

const getCookie = (res: request.Response) => {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  return header?.find((c) => c.startsWith('triage_session='));
};

describe('auth', () => {
  it('registers a user, hashes the password and sets an httpOnly session cookie', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada Lovelace', email: 'ADA@Example.com ', password: 'password123' });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com' });
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const cookie = getCookie(res);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const stored = await UserModel.findOne({ email: 'ada@example.com' }).select('+passwordHash').lean();
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt hash, not the plain password
    expect(stored?.passwordHash).not.toContain('password123');
  });

  it('returns 400 with field errors for an invalid body', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.fieldErrors).toEqual({
      name: ['Name must be at least 2 characters'],
      email: ['Enter a valid email address'],
      password: ['Password must be at least 8 characters'],
    });
  });

  it('rejects a duplicate email with 409 and an email field error', async () => {
    const body = { name: 'First', email: 'dup@example.com', password: 'password123' };
    await request(app).post('/api/auth/register').send(body).expect(201);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...body, name: 'Second' });
    expect(res.status).toBe(409);
    expect(res.body.fieldErrors.email).toEqual(['An account with this email already exists']);
  });

  it('logs in with the right password, rejects a wrong one, and logs out', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Grace', email: 'grace@example.com', password: 'password123' })
      .expect(201);

    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'grace@example.com', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    expect(getCookie(wrong)).toBeUndefined();

    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email: 'Grace@example.com', password: 'password123' });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe('grace@example.com');

    await agent.get('/api/auth/me').expect(200);

    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(204);
    expect(getCookie(logout)).toMatch(/Expires=Thu, 01 Jan 1970/);

    await agent.get('/api/auth/me').expect(401);
  });

  it('returns 401 for /me without a cookie or with a forged token', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Cookie', 'triage_session=not.a.jwt').expect(401);
  });
});
