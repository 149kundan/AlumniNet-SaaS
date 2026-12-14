import { Router } from 'express';
import { z } from 'zod';
import {
  applyJobSchema,
  createJobSchema,
  jobsQuerySchema,
  objectIdSchema,
  PERMISSIONS,
  updateJobStatusSchema,
} from '@alumninet/shared';
import { sendCreated, sendPaginated, sendSuccess } from '../../core/http/response.js';
import { authenticate } from '../../core/middleware/authenticate.js';
import { requireActiveMember, requirePermission } from '../../core/middleware/authorize.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { validate } from '../../core/middleware/validate.js';
import { jobService } from './job.service.js';

export const jobRouter = Router();

jobRouter.use(resolveTenant, authenticate(), requireActiveMember);

jobRouter.get('/', validate({ query: jobsQuerySchema }), async (req, res, next) => {
  try {
    const query = req.query as unknown as Parameters<typeof jobService.listJobs>[0];
    const result = await jobService.listJobs(query, {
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
});

jobRouter.post(
  '/',
  requirePermission(PERMISSIONS.JOBS_CREATE),
  validate({ body: createJobSchema }),
  async (req, res, next) => {
    try {
      const created = await jobService.createJob({
        tenant: req.tenant!,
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

jobRouter.post(
  '/:jobId/apply',
  requirePermission(PERMISSIONS.JOBS_APPLY),
  validate({
    params: z.object({ jobId: objectIdSchema }),
    body: applyJobSchema,
  }),
  async (req, res, next) => {
    try {
      const app = await jobService.applyToJob({
        jobId: req.params.jobId as string,
        applicantId: req.authUser!.id,
        actorRole: req.authUser!.role,
        input: req.body,
      });
      sendCreated(res, app);
    } catch (err) {
      next(err);
    }
  },
);

jobRouter.get(
  '/:jobId/applications',
  validate({ params: z.object({ jobId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const apps = await jobService.listApplicationsForJob({
        jobId: req.params.jobId as string,
        viewerId: req.authUser!.id,
        viewerRole: req.authUser!.role,
      });
      sendSuccess(res, apps);
    } catch (err) {
      next(err);
    }
  },
);

jobRouter.patch(
  '/:jobId/status',
  validate({
    params: z.object({ jobId: objectIdSchema }),
    body: updateJobStatusSchema,
  }),
  async (req, res, next) => {
    try {
      const updated = await jobService.updateJobStatus({
        jobId: req.params.jobId as string,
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