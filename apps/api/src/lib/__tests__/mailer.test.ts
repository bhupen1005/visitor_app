import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { CapturingMailer, ConsoleMailer, getMailer, resetMailer, setMailer } from '../mailer.js';
import { resetEnvCache } from '../env.js';

describe('mailer', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://x:x@localhost:5432/x';
    process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
    process.env.SIGNED_URL_SECRET = 'c'.repeat(32);
    resetEnvCache();
    resetMailer();
  });

  afterAll(() => {
    resetMailer();
  });

  it('defaults to ConsoleMailer when MAILER_DRIVER=console', () => {
    process.env.MAILER_DRIVER = 'console';
    resetEnvCache();
    expect(getMailer()).toBeInstanceOf(ConsoleMailer);
  });

  it('throws if MAILER_DRIVER=resend without RESEND_API_KEY', () => {
    process.env.MAILER_DRIVER = 'resend';
    delete process.env.RESEND_API_KEY;
    resetEnvCache();
    expect(() => getMailer()).toThrowError(/RESEND_API_KEY/);
  });

  it('CapturingMailer records every send for tests to assert against', async () => {
    const mailer = new CapturingMailer();
    setMailer(mailer);
    await getMailer().send({ to: 'a@b.c', subject: 'hi', text: 't', html: '<p>h</p>' });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe('a@b.c');
  });
});
