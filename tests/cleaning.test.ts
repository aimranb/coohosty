import { expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ limits: vi.fn(), sessions: vi.fn(), emails: vi.fn() }));
vi.mock('@/lib/db', () => ({ db: { rateLimit: { deleteMany: mocks.limits }, session: { deleteMany: mocks.sessions } } }));
vi.mock('@/server/emails', () => ({ deliverEmails: mocks.emails }));
vi.mock('@/server/orders', () => ({ morningReminder: vi.fn() }));
import { GET } from '@/app/api/cron/emails/route';

it('cleans expired technical records every day, even without CRON_SECRET, and nothing else', async () => {
  vi.stubEnv('CRON_SECRET', '');
  const response = await GET(new Request('http://localhost/api/cron/emails'));
  expect(response.status).toBe(401);
  for (const clean of [mocks.limits, mocks.sessions]) {
    expect(clean).toHaveBeenCalledTimes(1);
    expect(clean.mock.calls[0][0].where.expiresAt.lt.getTime()).toBeLessThanOrEqual(Date.now());
  }
  expect(mocks.emails).not.toHaveBeenCalled();
  mocks.limits.mockRejectedValue(new Error('down'));
  expect((await GET(new Request('http://localhost/api/cron/emails'))).status).toBe(401);
});
