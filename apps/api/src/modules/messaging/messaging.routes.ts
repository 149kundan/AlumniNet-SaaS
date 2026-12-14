import { Router } from 'express';
import { z } from 'zod';
import { objectIdSchema, sendMessageSchema, startThreadSchema } from '@alumninet/shared';
import { sendCreated, sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import { requireActiveMember } from '../../core/middleware/authorize.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import {
  getThreadMessages,
  listUserThreads,
  sendMessageToThread,
  startOrGetThread,
} from './messaging.service.js';

export const messagingRouter = Router();

messagingRouter.use(resolveTenant, authenticate(), requireActiveMember);

messagingRouter.get('/threads', async (req, res, next) => {
  try {
    const threads = await listUserThreads(req.authUser!.id);
    sendSuccess(res, threads);
  } catch (err) {
    next(err);
  }
});

messagingRouter.post('/threads', validate({ body: startThreadSchema }), async (req, res, next) => {
  try {
    const result = await startOrGetThread({
      tenantId: req.tenant!._id.toString(),
      userId: req.authUser!.id,
      input: req.body,
    });
    sendCreated(res, result);
  } catch (err) {
    next(err);
  }
});

messagingRouter.get(
  '/threads/:threadId/messages',
  validate({ params: z.object({ threadId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const messages = await getThreadMessages(
        req.authUser!.id,
        req.params.threadId as string,
      );
      sendSuccess(res, messages);
    } catch (err) {
      next(err);
    }
  },
);

messagingRouter.post(
  '/threads/:threadId/messages',
  validate({
    params: z.object({ threadId: objectIdSchema }),
    body: sendMessageSchema,
  }),
  async (req, res, next) => {
    try {
      const message = await sendMessageToThread({
        tenantId: req.tenant!._id.toString(),
        userId: req.authUser!.id,
        threadId: req.params.threadId as string,
        input: req.body,
      });
      sendCreated(res, message);
    } catch (err) {
      next(err);
    }
  },
);