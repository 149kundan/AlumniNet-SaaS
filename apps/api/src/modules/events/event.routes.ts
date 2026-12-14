import { Router } from 'express';
import { z } from 'zod';

import {
  createEventSchema,
  objectIdSchema,
  PERMISSIONS,
  rsvpEventSchema,
} from '@alumninet/shared';
import { sendCreated, sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import { requireActiveMember, requirePermission } from '../../core/middleware/authorize.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import { eventService } from './event.service.js';

export const eventRouter = Router();

eventRouter.use(resolveTenant, authenticate(), requireActiveMember);

eventRouter.get('/', async (req, res, next) => {
  try {
    const events = await eventService.listEvents(req.authUser!.id);
    sendSuccess(res, events);
  } catch (err) {
    next(err);
  }
});

eventRouter.post(
  '/',
  requirePermission(PERMISSIONS.EVENTS_CREATE_AND_MANAGE),
  validate({ body: createEventSchema }),
  async (req, res, next) => {
    try {
      const created = await eventService.createEvent({
        tenantId: req.tenant!._id,
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        input: req.body,
      });
      sendCreated(res, created);
    } catch (err) {
      next(err);
    }
  },
);

eventRouter.post(
  '/:eventId/rsvp',
  requirePermission(PERMISSIONS.EVENTS_RSVP),
  validate({
    params: z.object({ eventId: objectIdSchema }),
    body: rsvpEventSchema,
  }),
  async (req, res, next) => {
    try {
      const updated = await eventService.setRsvp({
        eventId: req.params.eventId as string,
        userId: req.authUser!.id,
        input: req.body,
      });
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  },
);