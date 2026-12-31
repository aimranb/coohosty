import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { id: string; tokenHash: string; userId: string; expiresAt: Date };
const state = vi.hoisted(() => ({ rows: [] as { id: string; tokenHash: string; userId: string; expiresAt: Date }[], admin: null as { id: string; email: string } | null, allowed: true, opened: [] as unknown[] }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ db: { session: {
  create: async ({ data }: { data: Omit<Row, 'id'> }) => { state.rows.push({ id: `s${state.rows.length}`, ...data }); },
  findUnique: async ({ where }: { where: { tokenHash: string } }) => state.rows.find(row => row.tokenHash === where.tokenHash) ?? null,
  deleteMany: async ({ where }: { where: { id: string } }) => { const before = state.rows.length; state.rows = state.rows.filter(row => row.id !== where.id); return { count: before - state.rows.length }; },
} } }));
vi.mock('@/server/auth', () => ({ currentAdmin: async () => state.admin, createSession: async (...args: unknown[]) => { state.opened.push(args); } }));
vi.mock('@/server/rate-limit', () => ({ rateLimit: async () => state.allowed }));
process.env.AUTH_SECRET = 'x'.repeat(40);

import { POST as create } from '@/app/api/admin/login-code/route';
import { POST as signIn } from '@/app/api/auth/code/route';
import { privateDigest } from '@/server/security';

const request = (body?: unknown, origin = 'http://localhost') => new Request('http://localhost/api', { method: 'POST', headers: { origin }, body: body === undefined ? undefined : JSON.stringify(body) });
const newCode = async () => (await (await create(request())).json() as { code: string }).code;

describe('connexion du téléphone avec un code', () => {
  beforeEach(() => { state.rows = []; state.opened = []; state.allowed = true; state.admin = { id: 'u1', email: 'a@b.co' }; });

  it('donne un code seulement à un administrateur connecté, depuis le site', async () => {
    expect((await create(request(undefined, 'https://autre.com'))).status).toBe(403);
    state.admin = null;
    expect((await create(request())).status).toBe(401);
    expect(state.rows).toHaveLength(0);
  });
  it('connecte le téléphone 30 jours, une seule fois', async () => {
    const code = await newCode();
    expect(code).toMatch(/^\d{8}$/);
    expect(JSON.stringify(state.rows)).not.toContain(code);
    expect((await signIn(request({ code: `${code.slice(0, 4)} ${code.slice(4)}` }))).status).toBe(200);
    expect(state.opened).toEqual([['u1', true]]);
    expect((await signIn(request({ code }))).status).toBe(401);
    expect(state.opened).toHaveLength(1);
  });
  it('n’ouvre qu’une session quand deux appareils envoient le code ensemble', async () => {
    const code = await newCode();
    const answers = await Promise.all([signIn(request({ code })), signIn(request({ code }))]);
    expect(answers.map(answer => answer.status).sort()).toEqual([200, 401]);
    expect(state.opened).toHaveLength(1);
  });
  it('refuse un code faux, expiré, bloqué ou envoyé depuis un autre site', async () => {
    const code = await newCode();
    for (const wrong of ['', '1234', String((Number(code) + 1) % 1e8).padStart(8, '0'), privateDigest('x')]) expect((await signIn(request({ code: wrong }))).status).toBe(401);
    expect((await signIn(request({ code }, 'https://autre.com'))).status).toBe(403);
    state.allowed = false;
    expect((await signIn(request({ code }))).status).toBe(429);
    state.allowed = true;
    state.rows[0].expiresAt = new Date(Date.now() - 1);
    expect((await signIn(request({ code }))).status).toBe(401);
    expect(state.opened).toHaveLength(0);
  });
});
