import type { FastifyReply, FastifyRequest } from 'fastify';
import { verifyAccessToken, type AccessTokenPayload, type Role } from '../lib/jwt.js';
import { Unauthorized, Forbidden } from '../lib/errors.js';

declare module 'fastify' {
  interface FastifyRequest {
    user?: AccessTokenPayload;
  }
}

export function requireAuth(roles?: Role[]) {
  return async function (req: FastifyRequest, _reply: FastifyReply) {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) throw Unauthorized();
    const token = auth.slice('Bearer '.length).trim();
    if (!token) throw Unauthorized();
    let payload: AccessTokenPayload;
    try {
      payload = await verifyAccessToken(token);
    } catch {
      throw Unauthorized('Invalid or expired token');
    }
    req.user = payload;
    if (roles && !roles.includes(payload.role)) {
      throw Forbidden();
    }
  };
}
