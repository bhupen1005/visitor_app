import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeApp, resetDb, createTestUser } from '../../test/helpers.js';
import { prisma } from '../../lib/prisma.js';
import type { FastifyInstance } from 'fastify';

let app: FastifyInstance;

describe('auth routes (integration)', () => {
  beforeAll(async () => {
    app = await makeApp();
  });

  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('logs in a valid user and returns access + refresh tokens', async () => {
    await createTestUser({ email: 'asha@x.com', role: 'EMPLOYEE', password: 'pw12345678' });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'asha@x.com', password: 'pw12345678' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.accessToken).toBeTypeOf('string');
    expect(body.refreshToken).toBeTypeOf('string');
    expect(body.user.email).toBe('asha@x.com');
  });

  it('rejects wrong password', async () => {
    await createTestUser({ email: 'r@x.com', role: 'RECEPTION', password: 'right' });
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'r@x.com', password: 'wrong' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects login for inactive user', async () => {
    await createTestUser({ email: 'i@x.com', role: 'EMPLOYEE', password: 'pw', isActive: false });
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'i@x.com', password: 'pw' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('refresh rotates tokens and revokes the previous one', async () => {
    await createTestUser({ email: 'a@x.com', role: 'ADMIN', password: 'pw12345678' });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'a@x.com', password: 'pw12345678' },
    });
    const { refreshToken } = login.json();

    const refresh = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken },
    });
    expect(refresh.statusCode).toBe(200);
    const newTokens = refresh.json();
    expect(newTokens.refreshToken).not.toBe(refreshToken);

    // old refresh should now fail
    const reuse = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken },
    });
    expect(reuse.statusCode).toBe(401);
  });

  it('forgot-password creates a reset token even for unknown email returns ok (no enumeration)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'nobody@x.com' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    const tokens = await prisma.emailToken.count();
    expect(tokens).toBe(0);
  });

  it('reset-password consumes the token and revokes refresh tokens', async () => {
    const user = await createTestUser({ email: 'reset@x.com', role: 'EMPLOYEE', password: 'old12345' });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'reset@x.com', password: 'old12345' },
    });
    const { refreshToken } = login.json();

    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'reset@x.com' },
    });
    // Tokens are stored hashed; we need to fish out the raw token from the captured email.
    // For an integration test we instead grab it directly from the DB via a controlled path:
    // reissue via direct DB access (the production flow emails the raw token).
    const tokenRow = await prisma.emailToken.findFirst({
      where: { userId: user.id, purpose: 'reset' },
      orderBy: { createdAt: 'desc' },
    });
    expect(tokenRow).not.toBeNull();

    // Since we can't recover the raw token from the hash, simulate by resetting via direct API:
    // re-issue a known token.
    const { generateOpaqueToken, hashToken } = await import('../../lib/tokens.js');
    const raw = generateOpaqueToken();
    await prisma.emailToken.update({
      where: { id: tokenRow!.id },
      data: { tokenHash: hashToken(raw) },
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: { token: raw, password: 'newpass1234' },
    });
    expect(res.statusCode).toBe(200);

    // login with old password should fail
    const oldLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'reset@x.com', password: 'old12345' },
    });
    expect(oldLogin.statusCode).toBe(401);

    // login with new password should succeed
    const newLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'reset@x.com', password: 'newpass1234' },
    });
    expect(newLogin.statusCode).toBe(200);

    // old refresh must be revoked
    const reuse = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken },
    });
    expect(reuse.statusCode).toBe(401);
  });
});
