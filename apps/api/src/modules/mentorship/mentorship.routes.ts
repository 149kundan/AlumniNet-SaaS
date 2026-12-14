import { Router } from 'express';
import { z } from 'zod';
import {
  createMentorshipRequestSchema,
  mentorSearchQuerySchema,
  objectIdSchema,
  PERMISSIONS,
  respondMentorshipRequestSchema,
} from '@alumninet/shared';
import { sendCreated, sendPaginated, sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import { requireActiveMember, requirePermission } from '../../core/middleware/authorize.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import { mentorshipService } from './mentorship.service.js';

export const mentorshipRouter = Router();

mentorshipRouter.use(resolveTenant, authenticate(), requireActiveMember);

mentorshipRouter.get(
  '/mentors',
  requirePermission(PERMISSIONS.DIRECTORY_SEARCH),
  validate({ query: mentorSearchQuerySchema }),
  async (req, res, next) => {
    try {
      const query = req.query as unknown as Parameters<typeof mentorshipService.listMentors>[0];
      const result = await mentorshipService.listMentors(query, req.authUser!.role);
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

mentorshipRouter.post(
  '/requests',
  requirePermission(PERMISSIONS.MENTORSHIP_REQUEST),
  validate({ body: createMentorshipRequestSchema }),
  async (req, res, next) => {
    try {
      const created = await mentorshipService.createRequest({
        menteeId: req.authUser!.id,
        input: req.body,
      });
      sendCreated(res, created);
    } catch (err) {
      next(err);
    }
  },
);

mentorshipRouter.get('/requests', async (req, res, next) => {
  try {
    const items = await mentorshipService.listMyRequests(req.authUser!.id);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

mentorshipRouter.patch(
  '/requests/:requestId',
  validate({
    params: z.object({ requestId: objectIdSchema }),
    body: respondMentorshipRequestSchema,
  }),
  async (req, res, next) => {
    try {
      const updated = await mentorshipService.respondToRequest({
        requestId: req.params.requestId as string,
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        input: req.body,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);