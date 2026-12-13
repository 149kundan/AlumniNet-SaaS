import { Router } from 'express';
import { z } from 'zod';
import {
  directoryQuerySchema,
  objectIdSchema,
  PERMISSIONS,
  updateProfileSchema,
} from '@alumninet/shared';
import { sendPaginated, sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import { requireActiveMember, requirePermission } from '../../core/middleware/authorize.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import { userService } from './user.service.js';

export const userRouter = Router();

userRouter.use(resolveTenant, authenticate(), requireActiveMember);

userRouter.get(
  '/me',
  requirePermission(PERMISSIONS.PROFILE_MANAGE_OWN),
  async (req, res, next) => {
    try {
      const profile = await userService.getOwnProfile(req.authUser!.id);
      sendSuccess(res, profile);
    } catch (err) {
      next(err);
    }
  },
);

userRouter.patch(
  '/me',
  requirePermission(PERMISSIONS.PROFILE_MANAGE_OWN),
  validate({ body: updateProfileSchema }),
  async (req, res, next) => {
    try {
      const updated = await userService.updateOwnProfile(req.authUser!.id, req.body);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

userRouter.get(
  '/',
  requirePermission(PERMISSIONS.DIRECTORY_SEARCH),
  validate({ query: directoryQuerySchema }),
  async (req, res, next) => {
    try {
      const query = req.query as unknown as Parameters<typeof userService.searchDirectory>[0];
      const result = await userService.searchDirectory(query, {
        id: req.authUser!.id,
        role: req.authUser!.role,
      });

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

userRouter.get(
  '/:userId',
  requirePermission(PERMISSIONS.DIRECTORY_SEARCH),
  validate({ params: z.object({ userId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const userId = req.params.userId as string;
      const member = await userService.getMemberById(userId, {
        id: req.authUser!.id,
        role: req.authUser!.role,
      });
      sendSuccess(res, member);
    } catch (err) {
      next(err);
    }
  },
);