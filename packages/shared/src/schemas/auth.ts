import { z } from 'zod';
import { USER_ROLES } from '../constants/roles.js';
import { tenantSlugSchema } from './common.js';

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters long')
  .max(128, 'Password cannot exceed 128 characters');

export const registerSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required').toLowerCase(),
    password: passwordSchema,
    role: z.enum([USER_ROLES.ALUMNI, USER_ROLES.STUDENT]),
    firstName: z.string().trim().min(1, 'First name is required').max(60),
    lastName: z.string().trim().min(1, 'Last name is required').max(60),
    graduationYear: z.coerce.number().int().min(1940).max(2040).optional(),
    department: z.string().trim().max(100).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().min(16),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().min(16),
    password: passwordSchema,
  })
  .strict();

export const acceptInviteSchema = z
  .object({
    token: z.string().min(16),
    password: passwordSchema,
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const createTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: tenantSlugSchema,
    allowedEmailDomains: z.array(z.string().trim().toLowerCase().min(3)).min(1),
    autoApproveMatchingDomains: z.boolean().default(true),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1e3a8a'),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#f59e0b'),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type CreateTenantInput = z.infer<typeof createTenantSchema>;
