import { Router } from 'express';
import { sendSuccess } from '../../core/http/response.js';
import { resolveTenant } from '../../core/middleware/resolveTenant.js';
import { tenantService } from './tenant.service.js';

export const tenantRouter = Router();

/**
 * @openapi
 * /tenants/public/resolve:
 *   get:
 *     summary: Resolve public institution branding and feature flags
 *     tags: [Tenants]
 *     security:
 *       - TenantSlugHeader: []
 *     responses:
 *       200:
 *         description: Public tenant configuration
 */
tenantRouter.get('/public/resolve', resolveTenant, async (req, res, next) => {
  try {
    const data = await tenantService.getPublicTenantInfo(req.tenant!);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});
