import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { hashPassword } from '../lib/password.js';
import { generateOpaqueToken, hashToken, newId } from '../lib/tokens.js';
import { writeAudit } from '../lib/audit.js';
import { getMailer } from '../lib/mailer.js';
import { renderInviteEmail } from '../lib/templates.js';
import { loadEnv } from '../lib/env.js';
import { Conflict, NotFound, BadRequest } from '../lib/errors.js';

const RoleSchema = z.enum(['RECEPTION', 'EMPLOYEE', 'ADMIN']);
const INVITE_TTL_HOURS = 72;

function userView(u: {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'RECEPTION' | 'EMPLOYEE' | 'ADMIN';
  isActive: boolean;
  createdAt: Date;
}) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt.toISOString(),
  };
}

export async function userRoutes(app: FastifyInstance) {
  // List users (admin only)
  app.get('/', { preHandler: requireAuth(['ADMIN']) }, async (req) => {
    const query = z
      .object({
        role: RoleSchema.optional(),
        active: z.enum(['true', 'false']).optional(),
        q: z.string().optional(),
      })
      .parse(req.query);

    const users = await prisma.user.findMany({
      where: {
        role: query.role,
        isActive: query.active ? query.active === 'true' : undefined,
        OR: query.q
          ? [
              { email: { contains: query.q, mode: 'insensitive' } },
              { fullName: { contains: query.q, mode: 'insensitive' } },
            ]
          : undefined,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return { users: users.map(userView) };
  });

  // Invite a new user (admin only)
  app.post('/invite', { preHandler: requireAuth(['ADMIN']) }, async (req) => {
    const body = z
      .object({
        email: z.string().email(),
        fullName: z.string().min(1).max(120),
        role: RoleSchema,
        phone: z.string().max(40).optional(),
      })
      .parse(req.body);

    const email = body.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw Conflict('A user with that email already exists');

    // Random throwaway password — invitee must use the invite link to set their own.
    const placeholderHash = await hashPassword(generateOpaqueToken(48));

    const user = await prisma.user.create({
      data: {
        email,
        fullName: body.fullName,
        role: body.role,
        phone: body.phone,
        isActive: false,
        passwordHash: placeholderHash,
        invitedById: req.user!.sub,
      },
    });

    const token = generateOpaqueToken();
    await prisma.emailToken.create({
      data: {
        id: newId(),
        userId: user.id,
        purpose: 'invite',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000),
      },
    });

    const env = loadEnv();
    const inviteUrl = `${env.APP_BASE_URL}/accept-invite/${encodeURIComponent(token)}`;
    await getMailer().send(
      renderInviteEmail({
        to: user.email,
        fullName: user.fullName,
        inviteUrl,
        expiresInHours: INVITE_TTL_HOURS,
      }),
    );

    await writeAudit(prisma, {
      actorId: req.user!.sub,
      action: 'user.invite',
      entity: 'user',
      entityId: user.id,
      metadata: { role: user.role },
    });

    return { user: userView(user) };
  });

  // Resend invite (admin only)
  app.post('/:id/resend-invite', { preHandler: requireAuth(['ADMIN']) }, async (req) => {
    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    const user = await prisma.user.findUnique({ where: { id: params.id } });
    if (!user) throw NotFound('User not found');
    if (user.isActive) throw BadRequest('User is already active');

    // Invalidate any outstanding invites for this user.
    await prisma.emailToken.updateMany({
      where: { userId: user.id, purpose: 'invite', consumedAt: null },
      data: { consumedAt: new Date() },
    });

    const token = generateOpaqueToken();
    await prisma.emailToken.create({
      data: {
        userId: user.id,
        purpose: 'invite',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000),
      },
    });

    const env = loadEnv();
    const inviteUrl = `${env.APP_BASE_URL}/accept-invite/${encodeURIComponent(token)}`;
    await getMailer().send(
      renderInviteEmail({
        to: user.email,
        fullName: user.fullName,
        inviteUrl,
        expiresInHours: INVITE_TTL_HOURS,
      }),
    );

    await writeAudit(prisma, {
      actorId: req.user!.sub,
      action: 'user.invite_resend',
      entity: 'user',
      entityId: user.id,
    });
    return { ok: true };
  });

  // Update a user (admin only)
  app.patch('/:id', { preHandler: requireAuth(['ADMIN']) }, async (req) => {
    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    const body = z
      .object({
        fullName: z.string().min(1).max(120).optional(),
        phone: z.string().max(40).nullable().optional(),
        role: RoleSchema.optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);

    const existing = await prisma.user.findUnique({ where: { id: params.id } });
    if (!existing) throw NotFound('User not found');

    const updated = await prisma.user.update({
      where: { id: params.id },
      data: {
        fullName: body.fullName,
        phone: body.phone,
        role: body.role,
        isActive: body.isActive,
      },
    });

    await writeAudit(prisma, {
      actorId: req.user!.sub,
      action: 'user.update',
      entity: 'user',
      entityId: updated.id,
      metadata: body as Record<string, unknown>,
    });
    return { user: userView(updated) };
  });

  // Soft-delete (deactivate) a user (admin only)
  app.delete('/:id', { preHandler: requireAuth(['ADMIN']) }, async (req) => {
    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    if (params.id === req.user!.sub) throw BadRequest('You cannot deactivate yourself');
    const user = await prisma.user.findUnique({ where: { id: params.id } });
    if (!user) throw NotFound('User not found');

    await prisma.user.update({ where: { id: params.id }, data: { isActive: false } });
    await prisma.refreshToken.updateMany({
      where: { userId: params.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await writeAudit(prisma, {
      actorId: req.user!.sub,
      action: 'user.deactivate',
      entity: 'user',
      entityId: params.id,
    });
    return { ok: true };
  });
}
