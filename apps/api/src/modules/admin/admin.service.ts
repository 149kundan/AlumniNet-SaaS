import mongoose, { type FilterQuery } from 'mongoose';
import {
  MEMBERSHIP_STATUSES,
  PLAN_CODES,
  USER_ROLES,
  type AdminMemberItemDto,
  type AdminUsersQueryInput,
  type InstitutionOverviewDto,
  type UpdateMemberStatusInput,
  type UpdateTenantSettingsInput,
} from '@alumninet/shared';
import { AppError } from '../../core/errors/AppError.js';
import { auditService } from '../../core/services/audit.service.js';
import { RefreshTokenModel } from '../auth/token.model.js';
import { SubscriptionModel, SubscriptionPlanModel } from '../subscriptions/subscription.model.js';
import { TenantModel, type TenantDocument } from '../tenants/tenant.model.js';
import { UserModel, type UserDocument } from '../users/user.model.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const adminService = {
  async getOverview(tenant: TenantDocument): Promise<InstitutionOverviewDto> {
    const [
      subscription,
      totalMembers,
      activeAlumni,
      activeStudents,
      pendingApprovalCount,
      activeMentorsCount,
    ] = await Promise.all([
      SubscriptionModel.findOne({ tenantId: tenant._id }).lean(),
      UserModel.countDocuments({
        deletedAt: null,
        role: { $in: [USER_ROLES.ALUMNI, USER_ROLES.STUDENT, USER_ROLES.INSTITUTION_ADMIN] },
      }),
      UserModel.countDocuments({
        deletedAt: null,
        role: USER_ROLES.ALUMNI,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      }),
      UserModel.countDocuments({
        deletedAt: null,
        role: USER_ROLES.STUDENT,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      }),
      UserModel.countDocuments({
        deletedAt: null,
        membershipStatus: MEMBERSHIP_STATUSES.PENDING_APPROVAL,
      }),
      UserModel.countDocuments({
        deletedAt: null,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        'mentorship.isMentor': true,
      }),
    ]);

    const plan = subscription
      ? await SubscriptionPlanModel.findById(subscription.planId).lean()
      : null;

    return {
      tenant: {
        id: tenant._id.toString(),
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
        allowedEmailDomains: tenant.allowedEmailDomains,
        autoApproveMatchingDomains: tenant.autoApproveMatchingDomains,
        branding: {
          logoUrl: tenant.branding.logoUrl,
          bannerUrl: tenant.branding.bannerUrl,
          primaryColor: tenant.branding.primaryColor,
          accentColor: tenant.branding.accentColor,
          welcomeMessage: tenant.branding.welcomeMessage,
        },
        settings: {
          studentDirectoryAccess: tenant.settings.studentDirectoryAccess,
          moderateJobsBeforePublish: tenant.settings.moderateJobsBeforePublish,
          allowStudentColdDMs: tenant.settings.allowStudentColdDMs,
        },
      },
      subscription: {
        planCode: subscription?.planCode ?? PLAN_CODES.STARTER,
        status: subscription?.status ?? 'ACTIVE',
        maxActiveUsers:
          subscription?.overrideQuotas?.maxActiveUsers ?? plan?.quotas.maxActiveUsers ?? 500,
      },
      metrics: {
        totalMembers,
        activeAlumni,
        activeStudents,
        pendingApprovalCount,
        activeMentorsCount,
      },
    };
  },

  async listMembers(
    query: AdminUsersQueryInput,
  ): Promise<{ items: AdminMemberItemDto[]; total: number; page: number; limit: number }> {
    const filter: FilterQuery<UserDocument> = {
      deletedAt: null,
      role: query.role
        ? query.role
        : { $in: [USER_ROLES.INSTITUTION_ADMIN, USER_ROLES.ALUMNI, USER_ROLES.STUDENT] },
    };

    if (query.status) {
      filter.membershipStatus = query.status;
    }

    if (query.q) {
      const rx = { $regex: escapeRegex(query.q), $options: 'i' };
      filter.$or = [
        { email: rx },
        { 'profile.fullName': rx },
        { 'profile.department': rx },
        { 'profile.company': rx },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [users, total] = await Promise.all([
      UserModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      UserModel.countDocuments(filter),
    ]);

    return {
      items: users.map((u) => ({
        id: u._id.toString(),
        email: u.email,
        role: u.role,
        membershipStatus: u.membershipStatus,
        fullName: u.profile.fullName,
        department: u.profile.department,
        graduationYear: u.profile.graduationYear,
        company: u.profile.company,
        createdAt: u.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  },

  async updateMemberStatus(params: {
    targetUserId: string;
    input: UpdateMemberStatusInput;
    actorId: string;
    actorRole: string;
  }): Promise<AdminMemberItemDto> {
    if (params.targetUserId === params.actorId) {
      throw AppError.badRequest('You cannot modify your own membership status');
    }

    const user = await UserModel.findOne({
      _id: new mongoose.Types.ObjectId(params.targetUserId),
      deletedAt: null,
    });

    if (!user) {
      throw AppError.notFound('Member not found in this institution');
    }

    user.membershipStatus = params.input.status;

    if (params.input.status === MEMBERSHIP_STATUSES.ACTIVE && !user.verifiedAt) {
      user.verifiedAt = new Date();
      user.verifiedBy = new mongoose.Types.ObjectId(params.actorId);
    }

    if (
      params.input.status === MEMBERSHIP_STATUSES.SUSPENDED ||
      params.input.status === MEMBERSHIP_STATUSES.REJECTED
    ) {
      user.tokenVersion += 1;
      await RefreshTokenModel.updateMany(
        { userId: user._id },
        { $set: { isRevoked: true } },
      );
    }

    await user.save();

    await auditService.record({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'MEMBER_STATUS_UPDATED',
      targetType: 'User',
      targetId: user._id.toString(),
      metadata: { status: params.input.status },
    });

    return {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      membershipStatus: user.membershipStatus,
      fullName: user.profile.fullName,
      department: user.profile.department,
      graduationYear: user.profile.graduationYear,
      company: user.profile.company,
      createdAt: user.createdAt.toISOString(),
    };
  },

  async updateTenantSettings(params: {
    tenant: TenantDocument;
    input: UpdateTenantSettingsInput;
    actorId: string;
    actorRole: string;
  }) {
    const tenantDoc = await TenantModel.findById(params.tenant._id);
    if (!tenantDoc) {
      throw AppError.notFound('Institution workspace not found');
    }

    if (params.input.name !== undefined) tenantDoc.name = params.input.name;
    if (params.input.allowedEmailDomains !== undefined) {
      tenantDoc.allowedEmailDomains = Array.from(
        new Set(params.input.allowedEmailDomains.map((d) => d.trim().toLowerCase())),
      );
    }
    if (params.input.autoApproveMatchingDomains !== undefined) {
      tenantDoc.autoApproveMatchingDomains = params.input.autoApproveMatchingDomains;
    }

    if (params.input.branding) {
      if (params.input.branding.logoUrl !== undefined) {
        tenantDoc.branding.logoUrl = params.input.branding.logoUrl || undefined;
      }
      if (params.input.branding.bannerUrl !== undefined) {
        tenantDoc.branding.bannerUrl = params.input.branding.bannerUrl || undefined;
      }
      if (params.input.branding.primaryColor !== undefined) {
        tenantDoc.branding.primaryColor = params.input.branding.primaryColor;
      }
      if (params.input.branding.accentColor !== undefined) {
        tenantDoc.branding.accentColor = params.input.branding.accentColor;
      }
      if (params.input.branding.welcomeMessage !== undefined) {
        tenantDoc.branding.welcomeMessage = params.input.branding.welcomeMessage || undefined;
      }
    }

    if (params.input.settings) {
      if (params.input.settings.studentDirectoryAccess !== undefined) {
        tenantDoc.settings.studentDirectoryAccess = params.input.settings.studentDirectoryAccess;
      }
      if (params.input.settings.moderateJobsBeforePublish !== undefined) {
        tenantDoc.settings.moderateJobsBeforePublish =
          params.input.settings.moderateJobsBeforePublish;
      }
      if (params.input.settings.allowStudentColdDMs !== undefined) {
        tenantDoc.settings.allowStudentColdDMs = params.input.settings.allowStudentColdDMs;
      }
    }

    await tenantDoc.save();

    await auditService.record({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'TENANT_SETTINGS_UPDATED',
      targetType: 'Tenant',
      targetId: tenantDoc._id.toString(),
    });

    return tenantDoc;
  },
};