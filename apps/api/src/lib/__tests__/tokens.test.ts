import { describe, it, expect } from 'vitest';
import { generateOpaqueToken, hashToken } from '../tokens.js';

describe('tokens', () => {
  it('generates a token of the configured byte length (base64url)', () => {
    const t = generateOpaqueToken(32);
    // 32 bytes -> 43 chars base64url (no padding)
    expect(t).toHaveLength(43);
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('produces consistent sha-256 hex hashes', () => {
    const a = hashToken('hello');
    const b = hashToken('hello');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('hash differs for different inputs', () => {
    expect(hashToken('a')).not.toBe(hashToken('b'));
  });
});
