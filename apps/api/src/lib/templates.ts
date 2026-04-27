// Plain-text + HTML templates for the three transactional emails sent by the app.
// Kept inline (no template engine) — small, easy to read, easy to test.

import type { SendMailInput } from './mailer.js';

const APP_NAME = 'Visitor App';

function htmlShell(bodyHtml: string): string {
  return [
    '<!doctype html><html><body style="font-family: system-ui, sans-serif; color:#0f172a; max-width: 560px; margin: 0 auto; padding: 24px;">',
    `<h2 style="margin-top:0;">${APP_NAME}</h2>`,
    bodyHtml,
    '<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>',
    `<p style="color:#64748b;font-size:12px;">This is a transactional message from ${APP_NAME}.</p>`,
    '</body></html>',
  ].join('');
}

export function renderInviteEmail(input: {
  to: string;
  fullName: string;
  inviteUrl: string;
  expiresInHours: number;
}): SendMailInput {
  const text = [
    `Hi ${input.fullName},`,
    '',
    `You have been invited to ${APP_NAME}. Use the link below to set a password and activate your account (valid for ${input.expiresInHours}h):`,
    input.inviteUrl,
    '',
    'If you weren’t expecting this invite you can ignore this message.',
  ].join('\n');

  const html = htmlShell(
    `<p>Hi ${input.fullName},</p>
     <p>You have been invited to <strong>${APP_NAME}</strong>. Use the link below to set a password and activate your account (valid for ${input.expiresInHours}h):</p>
     <p><a href="${input.inviteUrl}">${input.inviteUrl}</a></p>
     <p>If you weren’t expecting this invite you can ignore this message.</p>`,
  );

  return { to: input.to, subject: `You’re invited to ${APP_NAME}`, text, html };
}

export function renderResetEmail(input: {
  to: string;
  resetUrl: string;
  expiresInHours: number;
}): SendMailInput {
  const text = [
    'A password reset was requested for your account.',
    '',
    `Open the link below to set a new password (valid for ${input.expiresInHours}h):`,
    input.resetUrl,
    '',
    'If you didn’t request this you can safely ignore this email.',
  ].join('\n');

  const html = htmlShell(
    `<p>A password reset was requested for your account.</p>
     <p>Open the link below to set a new password (valid for ${input.expiresInHours}h):</p>
     <p><a href="${input.resetUrl}">${input.resetUrl}</a></p>
     <p>If you didn’t request this you can safely ignore this email.</p>`,
  );

  return { to: input.to, subject: `Reset your ${APP_NAME} password`, text, html };
}

export function renderHostNotifyEmail(input: {
  to: string;
  hostName: string;
  visitorName: string;
  visitorCompany?: string | null;
  purpose: string;
  checkedInAt: Date;
}): SendMailInput {
  const when = input.checkedInAt.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const fromCompany = input.visitorCompany ? ` (${input.visitorCompany})` : '';

  const text = [
    `Hi ${input.hostName},`,
    '',
    `${input.visitorName}${fromCompany} has checked in to meet you.`,
    `Purpose: ${input.purpose}`,
    `Time: ${when}`,
    '',
    'Please head to reception when you’re ready.',
  ].join('\n');

  const html = htmlShell(
    `<p>Hi ${input.hostName},</p>
     <p><strong>${input.visitorName}</strong>${fromCompany} has checked in to meet you.</p>
     <ul>
       <li>Purpose: ${input.purpose}</li>
       <li>Time: ${when}</li>
     </ul>
     <p>Please head to reception when you’re ready.</p>`,
  );

  return {
    to: input.to,
    subject: `${input.visitorName} is here to see you`,
    text,
    html,
  };
}
