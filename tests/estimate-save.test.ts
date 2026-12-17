import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ find: vi.fn(), create: vi.fn(), admin: vi.fn() }));
vi.mock('@/server/auth', () => ({ currentAdmin: mocks.admin }));
vi.mock('@/lib/db', () => ({ db: { auditRequest: { findUnique: mocks.find }, activityLog: { create: mocks.create } } }));
import { POST } from '@/app/api/admin/requests/[id]/estimate/route';

const valid = { low: 4325, mid: 5767, high: 6920, keeps: 3675, commission: 20, source: 'market', plan: 'COHOST' };
const call = (body: unknown, id = 'req1') => POST(new Request(`http://localhost:3000/api/admin/requests/${id}/estimate`, { method: 'POST', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' }, body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });

beforeEach(() => { vi.clearAllMocks(); mocks.admin.mockResolvedValue({ id: 'admin', email: 'admin@example.com' }); mocks.find.mockResolvedValue({ id: 'req1' }); mocks.create.mockResolvedValue({}); });
describe('saving an estimate in a request', () => {
  it('records the estimate in the request history under the signed-in admin', async () => {
    const response = await call(valid);
    expect(response.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith({ data: { requestId: 'req1', userId: 'admin', action: expect.stringContaining('Estimation · 4 325 MAD') } });
  });
  it('rejects invalid figures and unknown requests without writing anything', async () => {
    expect((await call({ ...valid, commission: 90 })).status).toBe(422);
    mocks.find.mockResolvedValue(null);
    expect((await call(valid, 'missing')).status).toBe(404);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it('requires an admin session', async () => {
    mocks.admin.mockResolvedValue(null);
    expect((await call(valid)).status).toBe(401);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
