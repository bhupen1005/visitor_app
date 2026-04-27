import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type Role,
} from '../lib/jwt.js';
import { generateOpaqueToken, hashToken, newId } from '../lib/tokens.js';
import { Unauthorized, BadRequest, NotFound } from '../lib/errors.js';
import { writeAudit } from '../lib/audit.js';
import { getMailer } from '../lib/mailer.js';
import { renderResetEmail } from '../lib/templates.js';
import { loadEnv } from '../lib/env.js';

const REFRESH_TTL_DAYS = 30;
const INVITE_TTL_HOURS = 72;
const RESET_TTL_HOURS = 1;

function refreshExpiry() {
  return new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
}

async function issueTokens(userId: string, role: Role, email: string) {
  const access = await signAccessToken({ sub: userId, role, email });
  const jti = newId();
  const refresh = await signRefreshToken({ sub: userId, jti });
  await prisma.refreshToken.create({
    data: {
      id: jti,
      userId,
      tokenHash: hashToken(refresh),
      expiresAt: refreshExpiry(),
    },
  });
  return { access, refresh };
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/login', async (req) => {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!user || !user.isActive) throw Unauthorized('Invalid credentials');
    const ok = await verifyPassword(user.passwordHash, body.password);
    if (!ok) throw Unauthorized('Invalid credentials');

    const tokens = await issueTokens(user.id, user.role, user.email);
    await writeAudit(prisma, { actorId: user.id, action: 'auth.login', entity: 'user', entityId: user.id });
    return {
      accessToken: tokens.access,
      refreshToken: tokens.refresh,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    };
  });

  app.post('/refresh', async (req) => {
    const body = z.object({ refreshToken: z.string().min(1) }).parse(req.body);
    let decoded;
    try {
      decoded = await verifyRefreshToken(body.refreshToken);
    } catch {
      throw Unauthorized('Invalid refresh token');
    }
    const stored = await prisma.refreshToken.findUnique({ where: { id: decoded.jti } });
    if (!stored || stored.userId !== decoded.sub) throw Unauthorized('Invalid refresh token');
    if (stored.revokedAt) throw Unauthorized('Refresh token revoked');
    if (stored.expiresAt < new Date()) throw Unauthorized('Refresh token expired');
    if (stored.tokenHash !== hashToken(body.refreshToken)) throw Unauthorized('Invalid refresh token');

    const user = await prisma.user.findUnique({ where: { id: stored.userId } });
    if (!user || !user.isActive) throw Unauthorized('User not active');

    // Rotate: revoke old, issue new
    const tokens = await issueTokens(user.id, user.role, user.email);
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), replacedById: tokens.refresh },
    });
    return { accessToken: tokens.access, refreshToken: tokens.refresh };
  });

  app.post('/logout', async (req) => {
    const body = z.object({ refreshToken: z.string().min(1) }).parse(req.body);
    let decoded;
    try {
      decoded = await verifyRefreshToken(body.refreshToken);
    } catch {
      return { ok: true }; // idempotent
    }
    await prisma.refreshToken
      .update({ where: { id: decoded.jti }, data: { revokedAt: new Date() } })
      .catch(() => undefined);
    return { ok: true };
  });

  app.post('/accept-invite', async (req) => {
    const body = z
      .object({ token: z.string().min(1), password: z.string().min(8).max(200) })
      .parse(req.body);

    const tokenHash = hashToken(body.token);
    const record = await prisma.emailToken.findUnique({ where: { tokenHash } });
    if (!record || record.purpose !== 'invite') throw NotFound('Invite not found');
    if (record.consumedAt) throw BadRequest('Invite already used');
    if (record.expiresAt < new Date()) throw BadRequest('Invite expired');

    const passwordHash = await hashPassword(body.password);
    const [, user] = await prisma.$transaction([
      prisma.emailToken.update({ where: { id: record.id }, data: { consumedAt: new Date() } }),
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, isActive: true },
      }),
    ]);

    await writeAudit(prisma, { actorId: user.id, action: 'user.accept_invite', entity: 'user', entityId: user.id });
    return { ok: true };
  });

  app.post('/forgot-password', async (req) => {
    const body = z.object({ email: z.string().email() }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    // Always respond ok to avoid email enumeration
    if (!user || !user.isActive) return { ok: true };

    const token = generateOpaqueToken();
    await prisma.emailToken.create({
      data: {
        userId: user.id,
        purpose: 'reset',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + RESET_TTL_HOURS * 60 * 60 * 1000),
      },
    });

    const env = loadEnv();
    const link = `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(token)}`;
    await getMailer().send(renderResetEmail({ to: user.email, resetUrl: link, expiresInHours: RESET_TTL_HOURS }));
    await writeAudit(prisma, { actorId: user.id, action: 'auth.forgot_password', entity: 'user', entityId: user.id });
    return { ok: true };
  });

  app.post('/reset-password', async (req) => {
    const body = z
      .object({ token: z.string().min(1), password: z.string().min(8).max(200) })
      .parse(req.body);

    const tokenHash = hashToken(body.token);
    const record = await prisma.emailToken.findUnique({ where: { tokenHash } });
    if (!record || record.purpose !== 'reset') throw NotFound('Reset token not found');
    if (record.consumedAt) throw BadRequest('Token already used');
    if (record.expiresAt < new Date()) throw BadRequest('Token expired');

    const passwordHash = await hashPassword(body.password);
    await prisma.$transaction([
      prisma.emailToken.update({ where: { id: record.id }, data: { consumedAt: new Date() } }),
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await writeAudit(prisma, { actorId: record.userId, action: 'auth.reset_password', entity: 'user', entityId: record.userId });
    return { ok: true };
  });
}

// Helper exported for the user-invite flow (used by users.ts in step 5).
export async function createInviteToken(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);
  await prisma.emailToken.create({
    data: { userId, purpose: 'invite', tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
}
