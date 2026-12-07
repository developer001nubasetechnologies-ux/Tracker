import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

// Own file: config/env.ts must load for the first time with the stubbed variables below.
describe('Vercel entry (src/app.ts)', () => {
  it('names missing or invalid env vars in a JSON error instead of crashing', async () => {
    vi.stubEnv('VERCEL', '1');
    vi.stubEnv('MONGODB_URI', '');
    vi.stubEnv('JWT_SECRET', 'too-short');
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { default: app } = await import('../src/app.js');
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(500);
    expect(res.body.code).toBe('SERVER_MISCONFIGURED');
    expect(res.body.message).toContain('MONGODB_URI is required');
    expect(res.body.message).toContain('JWT_SECRET must be at least 32 characters');
    expect(res.body.message).not.toContain('too-short'); // never echoes values
  });
});
