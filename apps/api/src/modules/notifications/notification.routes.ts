import { Router } from 'express';
import { z } from 'zod';
import { objectIdSchema } from '@alumninet/shared';
import { sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import { requireActiveMember } from '../../core/middleware/authorize.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notification.service.js';

export const notificationRouter = Router();

notificationRouter.use(resolveTenant, authenticate(), requireActiveMember);

notificationRouter.get('/', async (req, res, next) => {
  try {
    const data = await listUserNotifications(req.authUser!.id);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch('/read-all', async (req, res, next) => {
  try {
    await markAllNotificationsRead(req.authUser!.id);
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch(
  '/:notificationId/read',
  validate({ params: z.object({ notificationId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      await markNotificationRead(req.authUser!.id, req.params.notificationId as string);
      sendSuccess(res, { updated: true });
    } catch (err) {
      next(err);
    }
  },
);