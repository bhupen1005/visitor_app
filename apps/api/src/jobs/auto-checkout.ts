import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';
import { writeAudit } from '../lib/audit.js';

// Visits still CHECKED_IN past this many hours are auto-flipped at the end-of-day sweep.
const AUTO_CHECKOUT_HOURS = Number(process.env.AUTO_CHECKOUT_HOURS ?? 12);

export interface AutoCheckoutResult {
  swept: number;
}

export async function runAutoCheckout(now: Date = new Date()): Promise<AutoCheckoutResult> {
  const threshold = new Date(now.getTime() - AUTO_CHECKOUT_HOURS * 60 * 60 * 1000);
  const stale = await prisma.visit.findMany({
    where: { status: 'CHECKED_IN', checkedInAt: { lt: threshold } },
    select: { id: true },
  });
  if (stale.length === 0) return { swept: 0 };

  await prisma.visit.updateMany({
    where: { id: { in: stale.map((v) => v.id) } },
    data: { status: 'CHECKED_OUT', checkedOutAt: now, checkedOutBy: 'auto' },
  });
  for (const v of stale) {
    await writeAudit(prisma, {
      actorId: null,
      action: 'visit.checkout',
      entity: 'visit',
      entityId: v.id,
      metadata: { auto: true, thresholdHours: AUTO_CHECKOUT_HOURS },
    });
  }
  return { swept: stale.length };
}

export function startAutoCheckoutCron(): cron.ScheduledTask {
  // Daily at 23:00 server-local.
  return cron.schedule('0 23 * * *', async () => {
    try {
      const r = await runAutoCheckout();
      console.log(`[cron] auto-checkout swept ${r.swept} visits`);
    } catch (err) {
      console.error('[cron] auto-checkout failed', err);
    }
  });
}

// CLI entrypoint for manual runs (`docker compose exec api node dist/jobs/auto-checkout.js`).
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  runAutoCheckout()
    .then((r) => {
      console.log(`Swept ${r.swept} visits`);
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
