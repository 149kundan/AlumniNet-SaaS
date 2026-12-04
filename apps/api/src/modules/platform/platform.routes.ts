import { Router } from 'express';
import { z } from 'zod';
import {
  createTenantSchema,
  loginSchema,
  objectIdSchema,
  USER_ROLES,
} from '@alumninet/shared';
import { env } from '../../config/env.js';
import { sendCreated, sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import { requireRoles } from '../../core/middleware/authorize.js';
import { authRateLimiter } from '../../core/middleware/rateLimiter.js';
import { validate } from '../../core/middleware/validate.js';
import { auditService } from '../../core/services/audit.service.js';
import { authService } from '../auth/auth.service.js';
import { SubscriptionModel } from '../subscriptions/subscription.model.js';
import { TenantModel } from '../tenants/tenant.model.js';
import { tenantService } from '../tenants/tenant.service.js';

export const platformRouter = Router();

const createTenantBodySchema = createTenantSchema.extend({
  adminEmail: z.string().trim().email().toLowerCase().optional(),
});

const updateTenantStatusSchema = z
  .object({
    status: z.enum(['ACTIVE', 'SUSPENDED']),
  })
  .strict();

platformRouter.post(
  '/auth/login',
  authRateLimiter,
  validate({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const { session, refreshToken } = await authService.loginPlatformAdmin(req.body);
      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: 'lax',
        path: env.API_PREFIX,
        maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
      });
      sendSuccess(res, session);
    } catch (err) {
      next(err);
    }
  },
);

platformRouter.get(
  '/tenants',
  authenticate({ allowPlatformAdmin: true }),
  requireRoles(USER_ROLES.SUPER_ADMIN),
  async (_req, res, next) => {
    try {
      const tenants = await TenantModel.find({}).sort({ createdAt: -1 }).lean();
      const subs = await SubscriptionModel.find({}).lean();
      const subMap = new Map(subs.map((s) => [s.tenantId.toString(), s]));

      const enriched = tenants.map((t) => ({
        id: t._id.toString(),
        name: t.name,
        slug: t.slug,
        status: t.status,
        allowedEmailDomains: t.allowedEmailDomains,
        subscription: subMap.get(t._id.toString()) ?? null,
        createdAt: t.createdAt,
      }));
      sendSuccess(res, enriched);
    } catch (err) {
      next(err);
    }
  },
);

platformRouter.post(
  '/tenants',
  authenticate({ allowPlatformAdmin: true }),
  requireRoles(USER_ROLES.SUPER_ADMIN),
  validate({ body: createTenantBodySchema }),
  async (req, res, next) => {
    try {
      const { adminEmail, ...tenantInput } = req.body as z.infer<typeof createTenantBodySchema>;
      const result = await tenantService.createTenantWithSubscription({
        input: tenantInput,
        adminEmail,
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
      });
      sendCreated(res, {
        tenant: result.tenant,
      });
    } catch (err) {
      next(err);
    }
  },
);

platformRouter.patch(
  '/tenants/:tenantId/status',
  authenticate({ allowPlatformAdmin: true }),
  requireRoles(USER_ROLES.SUPER_ADMIN),
  validate({
    params: z.object({ tenantId: objectIdSchema }),
    body: updateTenantStatusSchema,
  }),
  async (req, res, next) => {
    try {
      const tenant = await TenantModel.findByIdAndUpdate(
        req.params.tenantId,
        { $set: { status: req.body.status } },
        { new: true },
      ).lean();

      if (tenant) {
        await auditService.record({
          tenantId: tenant._id.toString(),
          actorId: req.authUser!.id,
          actorRole: req.authUser!.role,
          action: 'TENANT_STATUS_UPDATED',
          targetType: 'Tenant',
          targetId: tenant._id.toString(),
          metadata: { status: req.body.status },
        });
      }

      sendSuccess(res, tenant);
    } catch (err) {
      next(err);
    }
  },
);
