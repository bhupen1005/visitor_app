import Fastify, { type FastifyInstance } from 'fastify';
import sensible from '@fastify/sensible';
import { ZodError } from 'zod';
import { AppError } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { employeeRoutes } from './routes/employees.js';
import { photoRoutes } from './routes/photos.js';
import { visitRoutes } from './routes/visits.js';
import { auditRoutes } from './routes/audit.js';
import { startAutoCheckoutCron } from './jobs/auto-checkout.js';
import { loadEnv } from './lib/env.js';

export async function buildServer(): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });

  await app.register(sensible);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({ code: 'VALIDATION_ERROR', message: 'Invalid request', issues: err.issues });
    }
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({ code: err.code ?? 'ERROR', message: err.message });
    }
    req.log.error(err);
    return reply.status(500).send({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
  });

  app.get('/api/v1/health', async () => ({ status: 'ok', time: new Date().toISOString() }));

  await app.register(async (api) => {
    await api.register(authRoutes, { prefix: '/auth' });
    await api.register(userRoutes, { prefix: '/users' });
    await api.register(employeeRoutes, { prefix: '/employees' });
    await api.register(photoRoutes, { prefix: '/photos' });
    await api.register(visitRoutes, { prefix: '/visits' });
    await api.register(auditRoutes, { prefix: '/audit' });
  }, { prefix: '/api/v1' });

  return app;
}

async function main() {
  const env = loadEnv();
  const app = await buildServer();
  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    startAutoCheckoutCron();
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  main();
}
