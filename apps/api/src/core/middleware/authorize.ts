import type { NextFunction, Request, Response } from 'express';
import {
  ERROR_CODES,
  hasPermission,
  MEMBERSHIP_STATUSES,
  type Permission,
  type UserRole,
} from '@alumninet/shared';
import { AppError } from '../errors/AppError.js';

export function requireActiveMember(req: Request, _res: Response, next: NextFunction): void {
  if (!req.authUser) {
    next(AppError.unauthorized());
    return;
  }

  if (req.authUser.membershipStatus !== MEMBERSHIP_STATUSES.ACTIVE) {
    next(
      AppError.forbidden(
        `Account membership status is ${req.authUser.membershipStatus}; active verification required`,
        ERROR_CODES.MEMBERSHIP_NOT_ACTIVE,
      ),
    );
    return;
  }

  next();
}

export function requireRoles(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(AppError.unauthorized());
      return;
    }

    if (!roles.includes(req.authUser.role)) {
      next(AppError.forbidden('Your role does not have access to this resource'));
      return;
    }

    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(AppError.unauthorized());
      return;
    }

    if (!hasPermission(req.authUser.role, permission)) {
      next(AppError.forbidden(`Missing required permission: ${permission}`));
      return;
    }

    next();
  };
}
