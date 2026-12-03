import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

describe('Concurrent Initial Owner Setup Protection', () => {
  it('allows only one request to succeed when two /api/auth/setup calls race concurrently', async () => {
    const req1 = SELF.fetch('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner_one',
        fullName: 'Owner One',
        password: 'StrongPassword1!',
      }),
    });

    const req2 = SELF.fetch('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner_two',
        fullName: 'Owner Two',
        password: 'StrongPassword2!',
      }),
    });

    const [res1, res2] = await Promise.all([req1, req2]);
    const statuses = [res1.status, res2.status].sort((a, b) => a - b);

    expect(statuses).toEqual([201, 403]);

    const userCount = await env.DB.prepare('SELECT COUNT(*) AS total FROM users').first<{
      total: number;
    }>();
    expect(userCount?.total).toBe(1);
  });
});
