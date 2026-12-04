import { Resend } from 'resend';
import { env } from '../../config/env.js';
import { logger } from '../logger/logger.js';

export interface SentEmailRecord {
  to: string;
  subject: string;
  html: string;
  meta?: Record<string, unknown>;
}

const resendClient = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

// Used only in automated test suites to inspect verification/reset links without mocking internals.
const testOutbox: SentEmailRecord[] = [];

export function getTestEmailOutbox(): SentEmailRecord[] {
  return testOutbox;
}

export function clearTestEmailOutbox(): void {
  testOutbox.length = 0;
}

async function sendEmail(params: SentEmailRecord): Promise<void> {
  if (env.NODE_ENV === 'test') {
    testOutbox.push(params);
    return;
  }

  if (!resendClient) {
    logger.info(
      { to: params.to, subject: params.subject, meta: params.meta },
      'RESEND_API_KEY not configured; email logged in development mode',
    );
    return;
  }

  const { error } = await resendClient.emails.send({
    from: env.EMAIL_FROM,
    to: params.to,
    subject: params.subject,
    html: params.html,
  });

  if (error) {
    logger.error({ error, to: params.to, subject: params.subject }, 'Resend email delivery failed');
    throw new Error(`Email delivery failed: ${error.message}`);
  }
}

export const emailService = {
  async sendVerificationEmail(params: {
    to: string;
    firstName: string;
    institutionName: string;
    verificationToken: string;
    tenantSlug: string;
  }): Promise<void> {
    const baseUrl = env.CLIENT_ORIGIN_ALLOWLIST.split(',')[0]?.trim() || 'http://localhost:5173';
    const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(params.verificationToken)}&tenant=${encodeURIComponent(params.tenantSlug)}`;

    await sendEmail({
      to: params.to,
      subject: `Verify your email for ${params.institutionName} on AlumniNet`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;">
          <h2>Welcome to ${params.institutionName}</h2>
          <p>Hi ${params.firstName},</p>
          <p>Please verify your email address to continue onboarding on AlumniNet:</p>
          <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 18px;background:#1e3a8a;color:#fff;text-decoration:none;border-radius:6px;">Verify Email</a></p>
          <p style="color:#64748b;font-size:12px;">Or use verification token: <code>${params.verificationToken}</code></p>
        </div>
      `,
      meta: { verificationToken: params.verificationToken, tenantSlug: params.tenantSlug },
    });
  },

  async sendPasswordResetEmail(params: {
    to: string;
    firstName: string;
    institutionName: string;
    resetToken: string;
    tenantSlug: string;
  }): Promise<void> {
    const baseUrl = env.CLIENT_ORIGIN_ALLOWLIST.split(',')[0]?.trim() || 'http://localhost:5173';
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(params.resetToken)}&tenant=${encodeURIComponent(params.tenantSlug)}`;

    await sendEmail({
      to: params.to,
      subject: `Reset your ${params.institutionName} AlumniNet password`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;">
          <h2>Password Reset Request</h2>
          <p>Hi ${params.firstName},</p>
          <p>Click below to reset your password (valid for 30 minutes):</p>
          <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#1e3a8a;color:#fff;text-decoration:none;border-radius:6px;">Reset Password</a></p>
        </div>
      `,
      meta: { resetToken: params.resetToken, tenantSlug: params.tenantSlug },
    });
  },

  async sendInviteEmail(params: {
    to: string;
    institutionName: string;
    inviteToken: string;
    tenantSlug: string;
    role: string;
  }): Promise<void> {
    const baseUrl = env.CLIENT_ORIGIN_ALLOWLIST.split(',')[0]?.trim() || 'http://localhost:5173';
    const inviteUrl = `${baseUrl}/accept-invite?token=${encodeURIComponent(params.inviteToken)}&tenant=${encodeURIComponent(params.tenantSlug)}`;

    await sendEmail({
      to: params.to,
      subject: `You are invited to join ${params.institutionName} on AlumniNet`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;">
          <h2>Invitation to ${params.institutionName}</h2>
          <p>You have been invited as <strong>${params.role}</strong>.</p>
          <p><a href="${inviteUrl}" style="display:inline-block;padding:10px 18px;background:#1e3a8a;color:#fff;text-decoration:none;border-radius:6px;">Accept Invitation</a></p>
        </div>
      `,
      meta: { inviteToken: params.inviteToken, tenantSlug: params.tenantSlug },
    });
  },
};
