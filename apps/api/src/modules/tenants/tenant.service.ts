import {
  PLAN_CODES,
  type CreateTenantInput,
  type PublicTenantDto,
  USER_ROLES,
} from '@alumninet/shared';
import { AppError } from '../../core/errors/AppError.js';
import { auditService } from '../../core/services/audit.service.js';
import { emailService } from '../../core/services/email.service.js';
import { generateOpaqueToken, sha256 } from '../../core/security/crypto.js';
import { AuthActionTokenModel } from '../auth/token.model.js';
import {
  ensureDefaultSubscriptionPlans,
  SubscriptionModel,
  SubscriptionPlanModel,
} from '../subscriptions/subscription.model.js';
import { TenantModel, type TenantDocument } from './tenant.model.js';

export const tenantService = {
  async getPublicTenantInfo(tenant: TenantDocument): Promise<PublicTenantDto> {
    const subscription = await SubscriptionModel.findOne({ tenantId: tenant._id })
      .populate('planId')
      .lean();

    const planDoc = subscription?.planId as unknown as
      | {
          code: typeof PLAN_CODES[keyof typeof PLAN_CODES];
          features: PublicTenantDto['features'];
        }
      | undefined;

    return {
      id: tenant._id.toString(),
      name: tenant.name,
      slug: tenant.slug,
      branding: {
        logoUrl: tenant.branding.logoUrl,
        bannerUrl: tenant.branding.bannerUrl,
        primaryColor: tenant.branding.primaryColor,
        accentColor: tenant.branding.accentColor,
        welcomeMessage: tenant.branding.welcomeMessage,
      },
      allowedEmailDomains: tenant.allowedEmailDomains,
      autoApproveMatchingDomains: tenant.autoApproveMatchingDomains,
      planCode: planDoc?.code ?? PLAN_CODES.STARTER,
      features: planDoc?.features ?? {
        mentorshipEnabled: true,
        jobsBoardEnabled: true,
        eventsEnabled: true,
        messagingEnabled: true,
        customDomainEnabled: false,
        analyticsExportEnabled: false,
      },
    };
  },

  async createTenantWithSubscription(params: {
    input: CreateTenantInput;
    adminEmail?: string;
    actorId: string;
    actorRole: string;
  }) {
    const existing = await TenantModel.findOne({ slug: params.input.slug }).lean();
    if (existing) {
      throw AppError.conflict(`Institution slug "${params.input.slug}" is already taken`);
    }

    await ensureDefaultSubscriptionPlans();
    const starterPlan = await SubscriptionPlanModel.findOne({ code: PLAN_CODES.STARTER }).lean();
    if (!starterPlan) {
      throw new Error('Default STARTER subscription plan not found');
    }

    const tenant = await TenantModel.create({
      name: params.input.name,
      slug: params.input.slug,
      allowedEmailDomains: params.input.allowedEmailDomains,
      autoApproveMatchingDomains: params.input.autoApproveMatchingDomains,
      branding: {
        primaryColor: params.input.primaryColor,
        accentColor: params.input.accentColor,
      },
      status: 'ACTIVE',
    });

    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await SubscriptionModel.create({
      tenantId: tenant._id,
      planId: starterPlan._id,
      planCode: starterPlan.code,
      billingCycle: 'MONTHLY',
      status: 'TRIALING',
      trialEndsAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    });

    let inviteToken: string | undefined;
    if (params.adminEmail) {
      inviteToken = generateOpaqueToken(32);
      await AuthActionTokenModel.create({
        tenantId: tenant._id,
        email: params.adminEmail.toLowerCase(),
        purpose: 'MEMBER_INVITE',
        tokenHash: sha256(inviteToken),
        presetRole: USER_ROLES.INSTITUTION_ADMIN,
        expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      });

      await emailService.sendInviteEmail({
        to: params.adminEmail.toLowerCase(),
        institutionName: tenant.name,
        inviteToken,
        tenantSlug: tenant.slug,
        role: USER_ROLES.INSTITUTION_ADMIN,
      });
    }

    await auditService.record({
      tenantId: tenant._id.toString(),
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'TENANT_PROVISIONED',
      targetType: 'Tenant',
      targetId: tenant._id.toString(),
      metadata: { slug: tenant.slug, name: tenant.name },
    });

    return { tenant, inviteToken };
  },
};
