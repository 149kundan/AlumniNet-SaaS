import type { Response } from 'express';
import type { ApiSuccessResponse, PaginationMeta } from '@alumninet/shared';
import { tenantContext } from '../context/tenantContext.js';

function getRequestId(res: Response): string {
  return tenantContext.get()?.requestId ?? (res.locals.requestId as string) ?? 'unknown';
}

export function sendSuccess<T>(res: Response, data: T, statusCode = 200): void {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    requestId: getRequestId(res),
  };
  res.status(statusCode).json(payload);
}

export function sendCreated<T>(res: Response, data: T): void {
  sendSuccess(res, data, 201);
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  meta: PaginationMeta,
): void {
  const payload: ApiSuccessResponse<T[]> = {
    success: true,
    data,
    meta,
    requestId: getRequestId(res),
  };
  res.status(200).json(payload);
}
