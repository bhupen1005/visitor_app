import { beforeAll, describe, it, expect } from 'vitest';
import { sign, verify } from '../signed-url.js';
import { resetEnvCache } from '../env.js';

beforeAll(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://x:x@localhost:5432/x';
  process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);
  process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
  process.env.SIGNED_URL_SECRET = 'c'.repeat(32);
  process.env.SIGNED_URL_TTL_SECONDS = '60';
  resetEnvCache();
});

describe('signed-url', () => {
  it('signs and verifies a fresh URL', () => {
    const params = sign('visit-1');
    expect(params.visitId).toBe('visit-1');
    expect(verify(params)).toEqual({ ok: true });
  });

  it('rejects an expired URL', () => {
    const params = sign('visit-1', -1);
    expect(verify(params)).toEqual({ ok: false, reason: 'expired' });
  });

  it('rejects a tampered visit id', () => {
    const params = sign('visit-1');
    expect(verify({ ...params, visitId: 'visit-2' })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a tampered signature', () => {
    const params = sign('visit-1');
    const tampered = `${params.sig.slice(0, -1)}A`;
    expect(verify({ ...params, sig: tampered })).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects a malformed signature', () => {
    const params = sign('visit-1');
    expect(verify({ ...params, sig: 'short' })).toEqual({ ok: false, reason: 'invalid' });
  });
});
