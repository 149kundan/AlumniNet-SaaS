import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { swaggerSpec } from './config/swagger.js';
import { logger } from './core/logger/logger.js';
import { errorHandler, notFoundHandler } from './core/middleware/errorHandler.js';
import { apiRateLimiter } from './core/middleware/rateLimiter.js';
import { requestIdMiddleware } from './core/middleware/requestId.js';
import { sanitizeInputMiddleware } from './core/middleware/sanitize.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { platformRouter } from './modules/platform/platform.routes.js';
import { tenantRouter } from './modules/tenants/tenant.routes.js';
import { userRouter } from './modules/users/user.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { mentorshipRouter } from './modules/mentorship/mentorship.routes.js';
import { eventRouter } from './modules/events/event.routes.js';
import { jobRouter } from './modules/jobs/job.routes.js';
import { messagingRouter } from './modules/messaging/messaging.routes.js';
import { notificationRouter } from './modules/notifications/notification.routes.js';

export function createApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      autoLogging: env.NODE_ENV !== 'test',
    }),
  );

  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
    }),
  );

  const allowedOrigins = env.CLIENT_ORIGIN_ALLOWLIST.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(sanitizeInputMiddleware);
  app.use(env.API_PREFIX, apiRateLimiter);

  app.use(`${env.API_PREFIX}/docs`, swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.use(`${env.API_PREFIX}/health`, healthRouter);
  app.use(`${env.API_PREFIX}/tenants`, tenantRouter);
  app.use(`${env.API_PREFIX}/auth`, authRouter);
  app.use(`${env.API_PREFIX}/platform`, platformRouter);
  app.use(`${env.API_PREFIX}/users`, userRouter);
  app.use(`${env.API_PREFIX}/admin`, adminRouter);
  app.use(`${env.API_PREFIX}/mentorship`, mentorshipRouter);
  app.use(`${env.API_PREFIX}/jobs`, jobRouter);
  app.use(`${env.API_PREFIX}/events`, eventRouter);
  app.use(`${env.API_PREFIX}/messages`, messagingRouter);
  app.use(`${env.API_PREFIX}/notifications`, notificationRouter);


  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
