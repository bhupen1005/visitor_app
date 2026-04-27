import { beforeAll, describe, it, expect } from 'vitest';
import { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from '../jwt.js';
import { resetEnvCache } from '../env.js';

beforeAll(() => {
  // Provide deterministic env for the JWT tests.
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://x:x@localhost:5432/x';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-1234567890';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-1234567890';
  process.env.SIGNED_URL_SECRET = 'test-signed-url-secret-1234567890';
  resetEnvCache();
});

describe('jwt', () => {
  it('signs and verifies an access token round-trip', async () => {
    const token = await signAccessToken({ sub: 'user-1', role: 'ADMIN', email: 'a@b.c' });
    const decoded = await verifyAccessToken(token);
    expect(decoded.sub).toBe('user-1');
    expect(decoded.role).toBe('ADMIN');
    expect(decoded.email).toBe('a@b.c');
    expect(decoded.iss).toBe('visitorapp');
  });

  it('signs and verifies a refresh token round-trip', async () => {
    const token = await signRefreshToken({ sub: 'user-1', jti: 'jti-1' });
    const decoded = await verifyRefreshToken(token);
    expect(decoded.sub).toBe('user-1');
    expect(decoded.jti).toBe('jti-1');
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await signAccessToken({ sub: 'user-1', role: 'ADMIN', email: 'a@b.c' });
    process.env.JWT_ACCESS_SECRET = 'different-secret-1234567890';
    resetEnvCache();
    await expect(verifyAccessToken(token)).rejects.toThrow();
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-1234567890';
    resetEnvCache();
  });
});
