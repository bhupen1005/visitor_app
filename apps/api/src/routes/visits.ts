import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { z } from 'zod';
import type { Prisma, Visit, User } from '@prisma/client';
import { VisitCreateBody, VisitListQuery } from '@visitorapp/shared';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { writeAudit } from '../lib/audit.js';
import { getMailer } from '../lib/mailer.js';
import { renderHostNotifyEmail } from '../lib/templates.js';
import { sign as signPhotoUrl, verify as verifyPhotoSig } from '../lib/signed-url.js';
import { readPhoto, deletePhoto } from '../lib/storage.js';
import { BadRequest, NotFound, Forbidden } from '../lib/errors.js';

type VisitWithHost = Visit & { host: Pick<User, 'id' | 'fullName' | 'email'> };

function toView(v: VisitWithHost) {
  return {
    id: v.id,
    visitorName: v.visitorName,
    visitorPhone: v.visitorPhone,
    visitorEmail: v.visitorEmail,
    visitorCompany: v.visitorCompany,
    hostId: v.hostId,
    hostName: v.host.fullName,
    hostEmail: v.host.email,
    purpose: v.purpose,
    notes: v.notes,
    status: v.status,
    source: v.checkedInBy,
    photoConsent: v.photoConsent,
    hasPhoto: !!v.photoPath,
    checkedInAt: v.checkedInAt.toISOString(),
    checkedOutAt: v.checkedOutAt?.toISOString() ?? null,
    checkedOutBy: v.checkedOutBy ?? null,
  };
}

async function consumePendingUploadOrThrow(photoUploadId: string | null | undefined) {
  if (!photoUploadId) return null;
  const pending = await prisma.pendingUpload.findUnique({ where: { id: photoUploadId } });
  if (!pending) throw BadRequest('photoUploadId not found or already used');
  if (pending.expiresAt < new Date()) {
    await deletePhoto(pending.filePath);
    await prisma.pendingUpload.delete({ where: { id: pending.id } }).catch(() => undefined);
    throw BadRequest('photoUploadId expired');
  }
  return pending;
}

async function notifyHost(visit: VisitWithHost) {
  try {
    await getMailer().send(
      renderHostNotifyEmail({
        to: visit.host.email,
        hostName: visit.host.fullName,
        visitorName: visit.visitorName,
        visitorCompany: visit.visitorCompany,
        purpose: visit.purpose,
        checkedInAt: visit.checkedInAt,
      }),
    );
  } catch (err) {
    // Don't fail the check-in if email delivery fails — just log it.
    console.error('host notify failed', err);
  }
}

async function createVisit(input: {
  body: z.infer<typeof VisitCreateBody>;
  source: 'KIOSK' | 'STAFF';
  checkedInByUserId?: string | null;
  actorId?: string | null;
}): Promise<VisitWithHost> {
  const { body, source, checkedInByUserId, actorId } = input;
  const host = await prisma.user.findUnique({ where: { id: body.hostId } });
  if (!host || !host.isActive) throw BadRequest('Host not found or inactive');
  if (host.role !== 'EMPLOYEE') throw BadRequest('Selected host is not an employee');
  if (body.photoConsent === false && body.photoUploadId) {
    throw BadRequest('Photo provided without consent');
  }

  const pending = await consumePendingUploadOrThrow(body.photoUploadId ?? null);

  const visit = await prisma.$transaction(async (tx) => {
    const created = await tx.visit.create({
      data: {
        visitorName: body.visitorName,
        visitorPhone: body.visitorPhone,
        visitorEmail: body.visitorEmail ?? null,
        visitorCompany: body.visitorCompany ?? null,
        hostId: body.hostId,
        purpose: body.purpose,
        notes: body.notes ?? null,
        photoConsent: body.photoConsent,
        photoPath: pending?.filePath ?? null,
        checkedInBy: source,
        checkedInByUserId: checkedInByUserId ?? null,
      },
      include: { host: { select: { id: true, fullName: true, email: true } } },
    });
    if (pending) await tx.pendingUpload.delete({ where: { id: pending.id } });
    return created;
  });

  await writeAudit(prisma, {
    actorId: actorId ?? null,
    action: 'visit.create',
    entity: 'visit',
    entityId: visit.id,
    metadata: { source, hostId: visit.hostId },
  });
  await notifyHost(visit);
  return visit;
}

export async function visitRoutes(app: FastifyInstance) {
  // Rate limit just the kiosk endpoint (no auth, public).
  await app.register(rateLimit, {
    global: false,
    max: 30,
    timeWindow: '1 minute',
  });

  // Public: kiosk check-in
  app.post('/kiosk', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => {
    const body = VisitCreateBody.parse(req.body);
    const visit = await createVisit({ body, source: 'KIOSK' });
    return {
      visitId: visit.id,
      hostName: visit.host.fullName,
      checkedInAt: visit.checkedInAt.toISOString(),
    };
  });

  // Authed: staff check-in
  app.post('/staff', { preHandler: requireAuth(['RECEPTION', 'ADMIN']) }, async (req) => {
    const body = VisitCreateBody.parse(req.body);
    const visit = await createVisit({
      body,
      source: 'STAFF',
      checkedInByUserId: req.user!.sub,
      actorId: req.user!.sub,
    });
    return { visit: toView(visit) };
  });

  // List
  app.get('/', { preHandler: requireAuth() }, async (req) => {
    const query = VisitListQuery.parse(req.query);
    const where: Prisma.VisitWhereInput = {
      status: query.status,
      hostId: query.hostId,
      checkedInAt:
        query.from || query.to
          ? {
              gte: query.from ? new Date(query.from) : undefined,
              lte: query.to ? new Date(query.to) : undefined,
            }
          : undefined,
      OR: query.q
        ? [
            { visitorName: { contains: query.q, mode: 'insensitive' } },
            { visitorPhone: { contains: query.q, mode: 'insensitive' } },
            { visitorCompany: { contains: query.q, mode: 'insensitive' } },
          ]
        : undefined,
    };

    // EMPLOYEE only sees their own hosted visits.
    if (req.user!.role === 'EMPLOYEE') {
      where.hostId = req.user!.sub;
    }

    const items = await prisma.visit.findMany({
      where,
      include: { host: { select: { id: true, fullName: true, email: true } } },
      orderBy: { checkedInAt: 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = items.length > query.limit;
    const page = hasMore ? items.slice(0, query.limit) : items;
    return {
      visits: page.map(toView),
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
    };
  });

  // Detail (with signed photo URL when applicable)
  app.get('/:id', { preHandler: requireAuth() }, async (req) => {
    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    const visit = await prisma.visit.findUnique({
      where: { id: params.id },
      include: { host: { select: { id: true, fullName: true, email: true } } },
    });
    if (!visit) throw NotFound('Visit not found');
    if (req.user!.role === 'EMPLOYEE' && visit.hostId !== req.user!.sub) throw Forbidden();

    const photoUrl = visit.photoPath ? signedPhotoUrl(visit.id) : null;
    return { visit: toView(visit), photoUrl };
  });

  // Manual checkout
  app.post('/:id/checkout', { preHandler: requireAuth() }, async (req) => {
    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    const visit = await prisma.visit.findUnique({ where: { id: params.id } });
    if (!visit) throw NotFound('Visit not found');
    if (req.user!.role === 'EMPLOYEE' && visit.hostId !== req.user!.sub) throw Forbidden();
    if (visit.status === 'CHECKED_OUT') throw BadRequest('Already checked out');

    const updated = await prisma.visit.update({
      where: { id: visit.id },
      data: { status: 'CHECKED_OUT', checkedOutAt: new Date(), checkedOutBy: req.user!.sub },
      include: { host: { select: { id: true, fullName: true, email: true } } },
    });
    await writeAudit(prisma, {
      actorId: req.user!.sub,
      action: 'visit.checkout',
      entity: 'visit',
      entityId: visit.id,
    });
    return { visit: toView(updated) };
  });

  // Stream the photo file via signed URL params (no JWT needed in the URL itself).
  // Auth still required so logs aren't world-readable.
  app.get('/:id/photo', { preHandler: requireAuth() }, async (req: FastifyRequest, reply: FastifyReply) => {
    const params = z.object({ id: z.string().uuid() }).parse(req.params);
    const query = z
      .object({ expires: z.coerce.number().int(), sig: z.string().min(1) })
      .parse(req.query);

    const verdict = verifyPhotoSig({ visitId: params.id, expiresAt: query.expires, sig: query.sig });
    if (!verdict.ok) throw Forbidden(`Invalid photo URL (${verdict.reason})`);

    const visit = await prisma.visit.findUnique({ where: { id: params.id }, select: { hostId: true, photoPath: true } });
    if (!visit || !visit.photoPath) throw NotFound('Photo not found');
    if (req.user!.role === 'EMPLOYEE' && visit.hostId !== req.user!.sub) throw Forbidden();

    const buf = await readPhoto(visit.photoPath);
    await writeAudit(prisma, { actorId: req.user!.sub, action: 'photo.view', entity: 'visit', entityId: params.id });
    return reply
      .type('image/jpeg')
      .header('cache-control', 'private, no-store')
      .send(buf);
  });
}

export function signedPhotoUrl(visitId: string): string {
  const params = signPhotoUrl(visitId);
  const qs = new URLSearchParams({ expires: String(params.expiresAt), sig: params.sig });
  return `/api/v1/visits/${visitId}/photo?${qs.toString()}`;
}
