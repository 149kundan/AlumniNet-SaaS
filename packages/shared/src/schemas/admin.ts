import { z } from 'zod';
import { PLAN_CODES } from '../constants/plans.js';
import { MEMBERSHIP_STATUSES, USER_ROLES } from '../constants/roles.js';
import { paginationQuerySchema, safeHttpUrlSchema } from './common.js';

const optionalUrlSchema = z.union([safeHttpUrlSchema, z.literal('')]).optional();

export const adminUsersQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum([
      MEMBERSHIP_STATUSES.PENDING_EMAIL,
      MEMBERSHIP_STATUSES.PENDING_APPROVAL,
      MEMBERSHIP_STATUSES.ACTIVE,
      MEMBERSHIP_STATUSES.SUSPENDED,
      MEMBERSHIP_STATUSES.REJECTED,
    ])
    .optional(),
  role: z
    .enum([USER_ROLES.INSTITUTION_ADMIN, USER_ROLES.ALUMNI, USER_ROLES.STUDENT])
    .optional(),
  q: z.string().trim().max(100).optional(),
});

export const updateMemberStatusSchema = z
  .object({
    status: z.enum([
      MEMBERSHIP_STATUSES.ACTIVE,
      MEMBERSHIP_STATUSES.REJECTED,
      MEMBERSHIP_STATUSES.SUSPENDED,
    ]),
  })
  .strict();

export const updateTenantSettingsSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    allowedEmailDomains: z.array(z.string().trim().toLowerCase().min(3)).min(1).optional(),
    autoApproveMatchingDomains: z.boolean().optional(),
    branding: z
      .object({
        logoUrl: optionalUrlSchema,
        bannerUrl: optionalUrlSchema,
        primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        welcomeMessage: z.string().trim().max(300).optional(),
      })
      .optional(),
    settings: z
      .object({
        studentDirectoryAccess: z.boolean().optional(),
        moderateJobsBeforePublish: z.boolean().optional(),
        allowStudentColdDMs: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

export const updateTenantPlanSchema = z
  .object({
    planCode: z.enum([PLAN_CODES.STARTER, PLAN_CODES.GROWTH, PLAN_CODES.ENTERPRISE]),
    status: z.enum(['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED']).optional(),
  })
  .strict();

export type AdminUsersQueryInput = z.infer<typeof adminUsersQuerySchema>;
export type UpdateMemberStatusInput = z.infer<typeof updateMemberStatusSchema>;
export type UpdateTenantSettingsInput = z.infer<typeof updateTenantSettingsSchema>;
export type UpdateTenantPlanInput = z.infer<typeof updateTenantPlanSchema>;