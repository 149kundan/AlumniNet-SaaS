import pino from 'pino';
import { env } from '../../config/env.js';
import { tenantContext } from '../context/tenantContext.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.passwordHash',
      '*.refreshToken',
      '*.accessToken',
      '*.token',
    ],
    censor: '[REDACTED]',
  },
  mixin() {
    const ctx = tenantContext.get();
    if (!ctx) return {};
    return {
      requestId: ctx.requestId,
      ...(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
      ...(ctx.userId ? { userId: ctx.userId } : {}),
    };
  },
});
