import { createHmac, timingSafeEqual } from 'node:crypto';
import { loadEnv } from './env.js';

// Tiny HMAC-signed URL params for /visits/:id/photo.
// We sign (visitId + expiresAt) so a leaked URL is short-lived and not transferable
// to a different visit.

export interface SignedPhotoParams {
  visitId: string;
  expiresAt: number; // epoch ms
  sig: string;
}

function secret(): Buffer {
  return Buffer.from(loadEnv().SIGNED_URL_SECRET, 'utf8');
}

function payload(visitId: string, expiresAt: number) {
  return `${visitId}|${expiresAt}`;
}

export function sign(visitId: string, ttlSeconds?: number): SignedPhotoParams {
  const env = loadEnv();
  const ttl = ttlSeconds ?? env.SIGNED_URL_TTL_SECONDS;
  const expiresAt = Date.now() + ttl * 1000;
  const sig = createHmac('sha256', secret()).update(payload(visitId, expiresAt)).digest('base64url');
  return { visitId, expiresAt, sig };
}

export function verify(params: { visitId: string; expiresAt: number; sig: string }): { ok: true } | { ok: false; reason: 'expired' | 'invalid' } {
  if (!Number.isFinite(params.expiresAt) || params.expiresAt < Date.now()) {
    return { ok: false, reason: 'expired' };
  }
  const expected = createHmac('sha256', secret()).update(payload(params.visitId, params.expiresAt)).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(params.sig, 'base64url');
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (actual.length !== expected.length) return { ok: false, reason: 'invalid' };
  if (!timingSafeEqual(actual, expected)) return { ok: false, reason: 'invalid' };
  return { ok: true };
}
