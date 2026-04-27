import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeApp, resetDb, createTestUser } from '../../test/helpers.js';
import { prisma } from '../../lib/prisma.js';
import { setMailer, CapturingMailer } from '../../lib/mailer.js';
import { signAccessToken } from '../../lib/jwt.js';
import type { FastifyInstance } from 'fastify';

let app: FastifyInstance;
let mailer: CapturingMailer;

async function bearer(userId: string, role: 'ADMIN' | 'RECEPTION' | 'EMPLOYEE', email: string) {
  const token = await signAccessToken({ sub: userId, role, email });
  return `Bearer ${token}`;
}

beforeAll(async () => {
  app = await makeApp();
});

afterAll(async () => {
  await app?.close();
  await prisma.$disconnect();
});

describe('user routes (integration)', () => {
  beforeEach(async () => {
    await resetDb();
    mailer = new CapturingMailer();
    setMailer(mailer);
  });

  it('rejects non-admin from listing users', async () => {
    const u = await createTestUser({ email: 'e@x.com', role: 'EMPLOYEE' });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { authorization: await bearer(u.id, 'EMPLOYEE', u.email) },
    });
    expect(res.statusCode).toBe(403);
  });

  it('admin invite creates an inactive user and sends an invite email', async () => {
    const admin = await createTestUser({ email: 'admin@x.com', role: 'ADMIN' });
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/users/invite',
      headers: { authorization: await bearer(admin.id, 'ADMIN', admin.email) },
      payload: { email: 'NEW@X.COM', fullName: 'New User', role: 'EMPLOYEE' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user.email).toBe('new@x.com');
    expect(body.user.isActive).toBe(false);

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe('new@x.com');
    expect(mailer.sent[0]?.subject).toContain('invited');

    const tokenRow = await prisma.emailToken.findFirst({ where: { purpose: 'invite' } });
    expect(tokenRow).not.toBeNull();
  });

  it('rejects duplicate invite for an existing email', async () => {
    const admin = await createTestUser({ email: 'admin@x.com', role: 'ADMIN' });
    await createTestUser({ email: 'taken@x.com', role: 'EMPLOYEE' });
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/users/invite',
      headers: { authorization: await bearer(admin.id, 'ADMIN', admin.email) },
      payload: { email: 'taken@x.com', fullName: 'Dup', role: 'EMPLOYEE' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('admin can update role and deactivate', async () => {
    const admin = await createTestUser({ email: 'admin@x.com', role: 'ADMIN' });
    const target = await createTestUser({ email: 'target@x.com', role: 'EMPLOYEE' });

    const auth = { authorization: await bearer(admin.id, 'ADMIN', admin.email) };

    const upd = await app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${target.id}`,
      headers: auth,
      payload: { role: 'RECEPTION', fullName: 'Renamed' },
    });
    expect(upd.statusCode).toBe(200);
    expect(upd.json().user.role).toBe('RECEPTION');
    expect(upd.json().user.fullName).toBe('Renamed');

    const del = await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${target.id}`,
      headers: auth,
    });
    expect(del.statusCode).toBe(200);
    const refetched = await prisma.user.findUnique({ where: { id: target.id } });
    expect(refetched?.isActive).toBe(false);
  });

  it('admin cannot deactivate themselves', async () => {
    const admin = await createTestUser({ email: 'a@x.com', role: 'ADMIN' });
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${admin.id}`,
      headers: { authorization: await bearer(admin.id, 'ADMIN', admin.email) },
    });
    expect(res.statusCode).toBe(400);
  });

  it('resend invite invalidates prior outstanding invite', async () => {
    const admin = await createTestUser({ email: 'a@x.com', role: 'ADMIN' });
    const auth = { authorization: await bearer(admin.id, 'ADMIN', admin.email) };

    const inv = await app.inject({
      method: 'POST',
      url: '/api/v1/users/invite',
      headers: auth,
      payload: { email: 'pending@x.com', fullName: 'Pending', role: 'EMPLOYEE' },
    });
    const userId = inv.json().user.id;

    await app.inject({
      method: 'POST',
      url: `/api/v1/users/${userId}/resend-invite`,
      headers: auth,
    });

    const tokens = await prisma.emailToken.findMany({ where: { userId, purpose: 'invite' } });
    const consumed = tokens.filter((t) => t.consumedAt !== null);
    const open = tokens.filter((t) => t.consumedAt === null);
    expect(consumed).toHaveLength(1);
    expect(open).toHaveLength(1);
  });
});

describe('employee routes (integration)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('search is public and returns only active EMPLOYEEs', async () => {
    await createTestUser({ email: 'asha@x.com', fullName: 'Asha Patel', role: 'EMPLOYEE' });
    await createTestUser({ email: 'rohan@x.com', fullName: 'Rohan Iyer', role: 'EMPLOYEE' });
    await createTestUser({ email: 'inactive@x.com', fullName: 'Off Boarded', role: 'EMPLOYEE', isActive: false });
    await createTestUser({ email: 'admin@x.com', fullName: 'Admin User', role: 'ADMIN' });

    const res = await app.inject({ method: 'GET', url: '/api/v1/employees/search?q=a' });
    expect(res.statusCode).toBe(200);
    const employees = res.json().employees as Array<{ email: string }>;
    const emails = employees.map((e) => e.email).sort();
    expect(emails).toEqual(['asha@x.com', 'rohan@x.com']);
  });

  it('me requires auth', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/employees/me' });
    expect(res.statusCode).toBe(401);
  });
});
