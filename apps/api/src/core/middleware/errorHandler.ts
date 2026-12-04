import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES, type ApiErrorResponse } from '@alumninet/shared';
import { env } from '../../config/env.js';
import { tenantContext } from '../context/tenantContext.js';
import { AppError } from '../errors/AppError.js';
import { logger } from '../logger/logger.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = tenantContext.get()?.requestId ?? (res.locals.requestId as string) ?? 'unknown';

  if (err instanceof AppError) {
    if (!err.isOperational || err.statusCode >= 500) {
      logger.error({ err }, err.message);
    }

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      requestId,
    };

    res.status(err.statusCode).json(body);
    return;
  }

  logger.error({ err }, 'Unhandled application error');

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected internal error occurred'
          : err instanceof Error
            ? err.message
            : 'Unknown error',
    },
    requestId,
  };

  res.status(500).json(body);
}
