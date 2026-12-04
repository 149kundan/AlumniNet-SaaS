import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { tenantContext } from '../context/tenantContext.js';

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && incoming.trim().length > 0 ? incoming.trim() : `req_${randomUUID()}`;

  res.setHeader('X-Request-Id', requestId);
  res.locals.requestId = requestId;

  tenantContext.run({ requestId }, () => {
    next();
  });
}
