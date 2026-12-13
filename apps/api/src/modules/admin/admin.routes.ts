import { Router } from 'express';
import { z } from 'zod';
import {
  adminUsersQuerySchema,
  objectIdSchema,
  PERMISSIONS,
  updateMemberStatusSchema,
  updateTenantSettingsSchema,
  USER_ROLES,
} from '@alumninet/shared';
import { sendPaginated, sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import {
  requireActiveMember,
  requirePermission,
  requireRoles,
} from '../../core/middleware/authorize.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import { adminService } from './admin.service.js';

export const adminRouter = Router();

adminRouter.use(
  resolveTenant,
  authenticate(),
  requireActiveMember,
  requireRoles(USER_ROLES.INSTITUTION_ADMIN),
);

adminRouter.get(
  '/overview',
  requirePermission(PERMISSIONS.TENANT_ANALYTICS_READ),
  async (req, res, next) => {
    try {
      const overview = await adminService.getOverview(req.tenant!);
      sendSuccess(res, overview);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.get(
  '/users',
  requirePermission(PERMISSIONS.USERS_VERIFY_AND_MANAGE),
  validate({ query: adminUsersQuerySchema }),
  async (req, res, next) => {
    try {
      const query = req.query as unknown as Parameters<typeof adminService.listMembers>[0];
      const result = await adminService.listMembers(query);
      sendPaginated(res, result.items, {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / result.limit),
      });
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.patch(
  '/users/:userId/status',
  requirePermission(PERMISSIONS.USERS_VERIFY_AND_MANAGE),
  validate({
    params: z.object({ userId: objectIdSchema }),
    body: updateMemberStatusSchema,
  }),
  async (req, res, next) => {
    try {
      const updated = await adminService.updateMemberStatus({
        targetUserId: req.params.userId as string,
        input: req.body,
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.patch(
  '/settings',
  requirePermission(PERMISSIONS.TENANT_SETTINGS_MANAGE),
  validate({ body: updateTenantSettingsSchema }),
  async (req, res, next) => {
    try {
      const updatedTenant = await adminService.updateTenantSettings({
        tenant: req.tenant!,
        input: req.body,
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
      });
      sendSuccess(res, updatedTenant);
    } catch (err) {
      next(err);
    }
  },
);