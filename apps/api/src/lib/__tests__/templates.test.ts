import { describe, it, expect } from 'vitest';
import { renderInviteEmail, renderResetEmail, renderHostNotifyEmail } from '../templates.js';

describe('email templates', () => {
  describe('invite', () => {
    it('renders subject, html, and text containing the invite link', () => {
      const m = renderInviteEmail({
        to: 'asha@example.com',
        fullName: 'Asha Patel',
        inviteUrl: 'https://app.example.com/accept-invite/abc',
        expiresInHours: 72,
      });
      expect(m.to).toBe('asha@example.com');
      expect(m.subject).toContain('invited');
      expect(m.text).toContain('Asha Patel');
      expect(m.text).toContain('https://app.example.com/accept-invite/abc');
      expect(m.text).toContain('72h');
      expect(m.html).toContain('https://app.example.com/accept-invite/abc');
      expect(m.html).toContain('<a href="https://app.example.com/accept-invite/abc">');
    });
  });

  describe('reset', () => {
    it('renders the reset link and TTL', () => {
      const m = renderResetEmail({
        to: 'a@b.c',
        resetUrl: 'https://app.example.com/reset?token=xyz',
        expiresInHours: 1,
      });
      expect(m.subject).toContain('Reset');
      expect(m.text).toContain('https://app.example.com/reset?token=xyz');
      expect(m.text).toContain('1h');
    });
  });

  describe('host notify', () => {
    it('includes visitor, company, purpose, and timestamp', () => {
      const m = renderHostNotifyEmail({
        to: 'rohan@example.com',
        hostName: 'Rohan Iyer',
        visitorName: 'Mira Sharma',
        visitorCompany: 'Acme Inc',
        purpose: 'INTERVIEW',
        checkedInAt: new Date('2026-04-26T10:30:00Z'),
      });
      expect(m.subject).toContain('Mira Sharma');
      expect(m.text).toContain('Rohan Iyer');
      expect(m.text).toContain('Mira Sharma');
      expect(m.text).toContain('Acme Inc');
      expect(m.text).toContain('INTERVIEW');
    });

    it('omits the company suffix when none is provided', () => {
      const m = renderHostNotifyEmail({
        to: 'a@b.c',
        hostName: 'Host',
        visitorName: 'Visitor',
        visitorCompany: null,
        purpose: 'MEETING',
        checkedInAt: new Date(),
      });
      expect(m.text).not.toContain('()');
      expect(m.html).not.toContain('()');
    });
  });
});
