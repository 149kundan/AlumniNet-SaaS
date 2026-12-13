import mongoose from 'mongoose';
import {
  ERROR_CODES,
  MEMBERSHIP_STATUSES,
  ROLE_PERMISSIONS,
  USER_ROLES,
  type AcceptInviteInput,
  type AuthSessionResponseDto,
  type AuthUserDto,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from '@alumninet/shared';
import { env } from '../../config/env.js';
import { tenantContext } from '../../core/context/tenantContext.js';
import { AppError } from '../../core/errors/AppError.js';
import { auditService } from '../../core/services/audit.service.js';
import { emailService } from '../../core/services/email.service.js';
import { generateFamilyId, generateOpaqueToken, sha256 } from '../../core/security/crypto.js';
import { signAccessToken } from '../../core/security/jwt.js';
import { hashPassword, verifyPassword } from '../../core/security/password.js';
import type { TenantDocument } from '../tenants/tenant.model.js';
import { UserModel, type UserDocument } from '../users/user.model.js';
import { AuthActionTokenModel, RefreshTokenModel } from './token.model.js';

const MULTI_TAB_GRACE_MS = 10_000;

function toAuthUserDto(user: UserDocument): AuthUserDto {
  return {
    id: user._id.toString(),
    tenantId: user.tenantId ? user.tenantId.toString() : null,
    email: user.email,
    role: user.role,
    membershipStatus: user.membershipStatus,
    permissions: ROLE_PERMISSIONS[user.role],
    profile: {
      firstName: user.profile.firstName,
      lastName: user.profile.lastName,
      fullName: user.profile.fullName,
      avatarUrl: user.profile.avatarUrl,
      headline: user.profile.headline,
      graduationYear: user.profile.graduationYear,
      department: user.profile.department,
    },
  };
}

function doesEmailMatchTenantDomains(email: string, allowedDomains: string[]): boolean {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return false;
  return allowedDomains.some((allowed) => allowed.toLowerCase() === domain);
}

async function issueSessionTokens(user: UserDocument): Promise<{
  session: AuthSessionResponseDto;
  refreshToken: string;
}> {
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    tenantId: user.tenantId ? user.tenantId.toString() : null,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });

  const refreshToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  await RefreshTokenModel.create({
    tenantId: user.tenantId,
    userId: user._id,
    tokenHash: sha256(refreshToken),
    familyId: generateFamilyId(),
    isRevoked: false,
    expiresAt,
  });

  return {
    session: {
      accessToken,
      user: toAuthUserDto(user),
    },
    refreshToken,
  };
}

export const authService = {
  async register(tenant: TenantDocument, input: RegisterInput) {
    const existing = await UserModel.findOne({ email: input.email }).lean();
    if (existing) {
      throw AppError.conflict('An account with this email already exists in this institution');
    }

    const passwordHash = await hashPassword(input.password);
    const fullName = `${input.firstName} ${input.lastName}`.trim();

    const user = await UserModel.create({
      tenantId: tenant._id,
      email: input.email,
      passwordHash,
      role: input.role,
      membershipStatus: MEMBERSHIP_STATUSES.PENDING_EMAIL,
      profile: {
        firstName: input.firstName,
        lastName: input.lastName,
        fullName,
        graduationYear: input.graduationYear,
        department: input.department,
        location: {},
        skills: [],
        socialLinks: {},
      },
    });

    const verifyToken = generateOpaqueToken(32);
    await AuthActionTokenModel.create({
      tenantId: tenant._id,
      userId: user._id,
      email: user.email,
      purpose: 'EMAIL_VERIFY',
      tokenHash: sha256(verifyToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await emailService.sendVerificationEmail({
      to: user.email,
      firstName: user.profile.firstName,
      institutionName: tenant.name,
      verificationToken: verifyToken,
      tenantSlug: tenant.slug,
    });

    await auditService.record({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'USER_REGISTERED',
      targetType: 'User',
      targetId: user._id.toString(),
      metadata: { role: user.role },
    });

    return {
      user: toAuthUserDto(user),
      message: 'Registration successful. Please check your email to verify your account.',
    };
  },

  async verifyEmail(tenant: TenantDocument, rawToken: string) {
    const tokenDoc = await AuthActionTokenModel.findOne({
      tokenHash: sha256(rawToken),
      purpose: 'EMAIL_VERIFY',
      usedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });

    if (!tokenDoc || !tokenDoc.userId) {
      throw AppError.badRequest('Verification token is invalid or has expired');
    }

    const user = await UserModel.findById(tokenDoc.userId);
    if (!user) {
      throw AppError.notFound('User account not found');
    }

    const autoApprove =
      tenant.autoApproveMatchingDomains &&
      doesEmailMatchTenantDomains(user.email, tenant.allowedEmailDomains);

    user.emailVerifiedAt = new Date();
    if (user.membershipStatus === MEMBERSHIP_STATUSES.PENDING_EMAIL) {
      user.membershipStatus = autoApprove
        ? MEMBERSHIP_STATUSES.ACTIVE
        : MEMBERSHIP_STATUSES.PENDING_APPROVAL;
      if (autoApprove) {
        user.verifiedAt = new Date();
      }
    }
    await user.save();

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    await auditService.record({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'EMAIL_VERIFIED',
      targetType: 'User',
      targetId: user._id.toString(),
      metadata: { membershipStatus: user.membershipStatus, autoApproved: autoApprove },
    });

    return {
      membershipStatus: user.membershipStatus,
      autoApproved: autoApprove,
    };
  },

  async login(input: LoginInput) {
    const user = await UserModel.findOne({
      email: input.email,
      deletedAt: null,
    }).select('+passwordHash');

    if (!user) {
      throw AppError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      throw AppError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
    }

    if (user.membershipStatus === MEMBERSHIP_STATUSES.PENDING_EMAIL) {
      throw AppError.forbidden(
        'Please verify your email address before logging in',
        ERROR_CODES.EMAIL_NOT_VERIFIED,
      );
    }

    if (user.membershipStatus === MEMBERSHIP_STATUSES.SUSPENDED) {
      throw AppError.forbidden(
        'Your account has been suspended',
        ERROR_CODES.MEMBERSHIP_NOT_ACTIVE,
      );
    }

    user.lastLoginAt = new Date();
    await user.save();

    return issueSessionTokens(user);
  },

  async loginPlatformAdmin(input: LoginInput) {
    return tenantContext.run(
      { requestId: tenantContext.get()?.requestId ?? 'platform', allowCrossTenant: true },
      async () => {
        const user = await UserModel.findOne({
          tenantId: null,
          email: input.email,
          role: USER_ROLES.SUPER_ADMIN,
          deletedAt: null,
        }).select('+passwordHash');

        if (!user) {
          throw AppError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
        }

        const valid = await verifyPassword(user.passwordHash, input.password);
        if (!valid) {
          throw AppError.unauthorized('Invalid email or password', ERROR_CODES.INVALID_CREDENTIALS);
        }

        user.lastLoginAt = new Date();
        await user.save();

        return issueSessionTokens(user);
      },
    );
  },

  async refresh(rawRefreshToken: string, tenant: TenantDocument | undefined) {
    const tokenHash = sha256(rawRefreshToken);

    const existing = await tenantContext.run(
      {
        requestId: tenantContext.get()?.requestId ?? 'refresh',
        allowCrossTenant: true,
      },
      async () => RefreshTokenModel.findOne({ tokenHash }),
    );

    if (!existing) {
      throw AppError.unauthorized('Invalid refresh token');
    }

    if (tenant && existing.tenantId && existing.tenantId.toString() !== tenant._id.toString()) {
      throw AppError.forbidden(
        'Refresh token does not belong to this institution',
        ERROR_CODES.FORBIDDEN_TENANT_MISMATCH,
      );
    }

    if (existing.expiresAt <= new Date()) {
      throw AppError.unauthorized('Refresh token expired', ERROR_CODES.TOKEN_EXPIRED);
    }

    // Reuse detection with short multi-tab grace window
    if (existing.isRevoked) {
      const withinGrace =
        existing.rotatedAt && Date.now() - existing.rotatedAt.getTime() < MULTI_TAB_GRACE_MS;

      if (!withinGrace) {
        await tenantContext.run(
          { requestId: tenantContext.get()?.requestId ?? 'reuse', allowCrossTenant: true },
          async () => {
            await RefreshTokenModel.updateMany(
              { familyId: existing.familyId },
              { $set: { isRevoked: true } },
            );
          },
        );

        await auditService.record({
          tenantId: existing.tenantId ? existing.tenantId.toString() : null,
          actorId: existing.userId.toString(),
          actorRole: 'SYSTEM',
          action: 'TOKEN_REUSE_DETECTED',
          targetType: 'RefreshToken',
          targetId: existing.familyId,
        });

        throw AppError.unauthorized(
          'Session security alert: refresh token reuse detected. Please log in again.',
          ERROR_CODES.TOKEN_REUSE_DETECTED,
        );
      }
    }

    const user = await tenantContext.run(
      { requestId: tenantContext.get()?.requestId ?? 'refresh-user', allowCrossTenant: true },
      async () =>
        UserModel.findOne({
          _id: existing.userId,
          deletedAt: null,
        }),
    );

    if (!user || user.membershipStatus === MEMBERSHIP_STATUSES.SUSPENDED) {
      throw AppError.unauthorized('Account unavailable');
    }

    const newRefreshToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

    await tenantContext.run(
      { requestId: tenantContext.get()?.requestId ?? 'rotate', allowCrossTenant: true },
      async () => {
        existing.isRevoked = true;
        existing.rotatedAt = new Date();
        await existing.save();

        await RefreshTokenModel.create({
          tenantId: existing.tenantId,
          userId: existing.userId,
          tokenHash: sha256(newRefreshToken),
          familyId: existing.familyId,
          isRevoked: false,
          expiresAt,
        });
      },
    );

    const accessToken = signAccessToken({
      sub: user._id.toString(),
      tenantId: user.tenantId ? user.tenantId.toString() : null,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    return {
      session: {
        accessToken,
        user: toAuthUserDto(user),
      },
      refreshToken: newRefreshToken,
    };
  },

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = sha256(rawRefreshToken);

    await tenantContext.run(
      { requestId: tenantContext.get()?.requestId ?? 'logout', allowCrossTenant: true },
      async () => {
        const tokenDoc = await RefreshTokenModel.findOne({ tokenHash }).lean();
        if (tokenDoc) {
          await RefreshTokenModel.updateMany(
            { familyId: tokenDoc.familyId },
            { $set: { isRevoked: true } },
          );
        }
      },
    );
  },

  async forgotPassword(tenant: TenantDocument, email: string): Promise<void> {
    const user = await UserModel.findOne({ email, deletedAt: null }).lean();
    if (!user) return; // Anti-enumeration: always succeed silently

    const resetToken = generateOpaqueToken(32);
    await AuthActionTokenModel.create({
      tenantId: tenant._id,
      userId: user._id,
      email: user.email,
      purpose: 'PASSWORD_RESET',
      tokenHash: sha256(resetToken),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    await emailService.sendPasswordResetEmail({
      to: user.email,
      firstName: user.profile.firstName,
      institutionName: tenant.name,
      resetToken,
      tenantSlug: tenant.slug,
    });
  },

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const tokenDoc = await AuthActionTokenModel.findOne({
      tokenHash: sha256(input.token),
      purpose: 'PASSWORD_RESET',
      usedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });

    if (!tokenDoc || !tokenDoc.userId) {
      throw AppError.badRequest('Password reset token is invalid or expired');
    }

    const user = await UserModel.findById(tokenDoc.userId);
    if (!user) {
      throw AppError.notFound('Account not found');
    }

    user.passwordHash = await hashPassword(input.password);
    user.tokenVersion += 1;
    await user.save();

    tokenDoc.usedAt = new Date();
    await tokenDoc.save();

    await tenantContext.run(
      { requestId: tenantContext.get()?.requestId ?? 'reset-password', allowCrossTenant: true },
      async () => {
        await RefreshTokenModel.updateMany(
          { userId: user._id },
          { $set: { isRevoked: true } },
        );
      },
    );

    await auditService.record({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'PASSWORD_RESET',
      targetType: 'User',
      targetId: user._id.toString(),
    });
  },

  async acceptInvite(tenant: TenantDocument, input: AcceptInviteInput) {
    const invite = await AuthActionTokenModel.findOne({
      tokenHash: sha256(input.token),
      purpose: 'MEMBER_INVITE',
      usedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });

    if (!invite) {
      throw AppError.badRequest('Invitation token is invalid or expired');
    }

    const existing = await UserModel.findOne({ email: invite.email }).lean();
    if (existing) {
      throw AppError.conflict('Account with this email already exists');
    }

    const firstName = input.firstName ?? invite.presetProfile?.firstName ?? 'Member';
    const lastName = input.lastName ?? invite.presetProfile?.lastName ?? 'User';
    const passwordHash = await hashPassword(input.password);

    const user = await UserModel.create({
      tenantId: tenant._id,
      email: invite.email,
      passwordHash,
      role: invite.presetRole ?? USER_ROLES.ALUMNI,
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      emailVerifiedAt: new Date(),
      verifiedAt: new Date(),
      profile: {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`.trim(),
        graduationYear: invite.presetProfile?.graduationYear,
        department: invite.presetProfile?.department,
        location: {},
        skills: [],
        socialLinks: {},
      },
    });

    invite.usedAt = new Date();
    await invite.save();

    return issueSessionTokens(user);
  },

  async getMe(userId: string): Promise<AuthUserDto> {
    const user = await UserModel.findById(new mongoose.Types.ObjectId(userId)).lean();
    if (!user) {
      throw AppError.notFound('User not found');
    }
    return toAuthUserDto(user);
  },
};
