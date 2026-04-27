// Integration-test helpers. Importing this file does NOT start a DB —
// the test runner expects a Postgres at DATABASE_URL with the visitorapp schema.
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../server.js';
import { prisma } from '../lib/prisma.js';
import { hashPassword } from '../lib/password.js';
import type { Role } from '@prisma/client';

export async function makeApp(): Promise<FastifyInstance> {
  const app = await buildServer();
  await app.ready();
  return app;
}

export async function resetDb(): Promise<void> {
  // Truncate everything between tests; cheap because tables are tiny.
  await prisma.$transaction([
    prisma.refreshToken.deleteMany(),
    prisma.emailToken.deleteMany(),
    prisma.pendingUpload.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.visit.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

export async function createTestUser(input: {
  email: string;
  fullName?: string;
  role: Role;
  password?: string;
  isActive?: boolean;
}) {
  return prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      fullName: input.fullName ?? input.email,
      role: input.role,
      isActive: input.isActive ?? true,
      passwordHash: await hashPassword(input.password ?? 'password123'),
    },
  });
}
