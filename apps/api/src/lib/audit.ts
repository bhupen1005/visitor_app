import type { PrismaClient } from '@prisma/client';

export interface AuditEvent {
  actorId?: string | null;
  action: string;          // e.g. 'visit.create', 'user.invite', 'visit.checkout'
  entity: string;          // e.g. 'visit', 'user'
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

export async function writeAudit(prisma: PrismaClient, event: AuditEvent) {
  await prisma.auditLog.create({
    data: {
      actorId: event.actorId ?? null,
      action: event.action,
      entity: event.entity,
      entityId: event.entityId ?? null,
      metadata: (event.metadata ?? null) as never,
    },
  });
}
