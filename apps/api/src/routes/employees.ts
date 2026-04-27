import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

export async function employeeRoutes(app: FastifyInstance) {
  // Employee typeahead — used by the kiosk + staff check-in form to pick a host.
  // The kiosk hits this WITHOUT auth (visitors must be able to pick their host).
  // We expose a minimal projection (id + fullName + email) and limit to active EMPLOYEEs.
  app.get('/search', async (req) => {
    const q = z.object({ q: z.string().max(100).optional() }).parse(req.query);
    const term = (q.q ?? '').trim();
    const employees = await prisma.user.findMany({
      where: {
        role: 'EMPLOYEE',
        isActive: true,
        OR: term
          ? [
              { fullName: { contains: term, mode: 'insensitive' } },
              { email: { contains: term, mode: 'insensitive' } },
            ]
          : undefined,
      },
      select: { id: true, fullName: true, email: true },
      orderBy: { fullName: 'asc' },
      take: 25,
    });
    return { employees };
  });

  // Authenticated employee can fetch their own profile.
  app.get('/me', { preHandler: requireAuth() }, async (req) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      select: { id: true, email: true, fullName: true, phone: true, role: true, isActive: true },
    });
    return { user };
  });
}
