import { Router } from 'express';
import { pingDatabase } from '../../config/database.js';
import { pingRedis } from '../../config/redis.js';
import { sendSuccess } from '../../core/http/response.js';

export const healthRouter = Router();

/**
 * @openapi
 * /health/live:
 *   get:
 *     summary: Process liveness check
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server process is alive
 */
healthRouter.get('/live', (_req, res) => {
  sendSuccess(res, {
    status: 'alive',
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

/**
 * @openapi
 * /health/ready:
 *   get:
 *     summary: Readiness check for MongoDB and optional Redis
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Dependencies are ready
 *       503:
 *         description: Dependency not ready
 */
healthRouter.get('/ready', async (_req, res) => {
  const dbReady = await pingDatabase().catch(() => false);
  const redisStatus = await pingRedis();

  const isReady = dbReady && redisStatus !== 'error';
  res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: {
      status: isReady ? 'ready' : 'degraded',
      dependencies: {
        mongodb: dbReady ? 'connected' : 'disconnected',
        redis: redisStatus,
      },
    },
  });
});
