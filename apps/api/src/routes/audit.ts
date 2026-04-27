import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

export async function auditRoutes(app: FastifyInstance) {
  app.get('/', { preHandler: requireAuth(['ADMIN']) }, async (req) => {
    const query = z
      .object({
        entity: z.enum(['user', 'visit']).optional(),
        action: z.string().max(80).optional(),
        cursor: z.string().uuid().optional(),
        limit: z.coerce.number().int().positive().max(100).default(50),
      })
      .parse(req.query);

    const items = await prisma.auditLog.findMany({
      where: { entity: query.entity, action: query.action },
      orderBy: { createdAt: 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = items.length > query.limit;
    const page = hasMore ? items.slice(0, query.limit) : items;
    return {
      entries: page.map((e) => ({
        id: e.id,
        actorId: e.actorId,
        action: e.action,
        entity: e.entity,
        entityId: e.entityId,
        metadata: e.metadata,
        createdAt: e.createdAt.toISOString(),
      })),
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
    };
  });
}
