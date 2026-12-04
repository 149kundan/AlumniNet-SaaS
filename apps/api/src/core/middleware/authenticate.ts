import type { NextFunction, Request, Response } from 'express';
import { ERROR_CODES, MEMBERSHIP_STATUSES, USER_ROLES } from '@alumninet/shared';
import { UserModel } from '../../modules/users/user.model.js';
import { tenantContext } from '../context/tenantContext.js';
import { AppError } from '../errors/AppError.js';
import { verifyAccessToken } from '../security/jwt.js';

export function authenticate(options: { allowPlatformAdmin?: boolean } = {}) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.header('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw AppError.unauthorized('Missing Bearer access token');
      }

      const token = authHeader.slice('Bearer '.length).trim();
      let decoded;
      try {
        decoded = verifyAccessToken(token);
      } catch {
        throw AppError.unauthorized('Invalid or expired access token', ERROR_CODES.TOKEN_EXPIRED);
      }

      if (options.allowPlatformAdmin) {
        if (decoded.role !== USER_ROLES.SUPER_ADMIN) {
          throw AppError.forbidden('Platform operator role required');
        }
        tenantContext.update({ allowCrossTenant: true, userId: decoded.sub });
      } else {
        if (!req.tenant) {
          throw new AppError({
            message: 'Tenant context is required for authentication',
            statusCode: 400,
            code: ERROR_CODES.TENANT_REQUIRED,
          });
        }
        if (decoded.tenantId !== req.tenant._id.toString()) {
          throw AppError.forbidden(
            'Access token does not belong to the requested institution',
            ERROR_CODES.FORBIDDEN_TENANT_MISMATCH,
          );
        }
      }

      const user = await UserModel.findOne(
        { _id: decoded.sub, deletedAt: null },
        { _id: 1, tenantId: 1, email: 1, role: 1, membershipStatus: 1, tokenVersion: 1 },
      ).lean();

      if (!user) {
        throw AppError.unauthorized('Account no longer exists');
      }

      if (user.tokenVersion !== decoded.tokenVersion) {
        throw AppError.unauthorized('Session has been revoked, please log in again');
      }

      if (user.membershipStatus === MEMBERSHIP_STATUSES.SUSPENDED) {
        throw AppError.forbidden(
          'Your account has been suspended by an administrator',
          ERROR_CODES.MEMBERSHIP_NOT_ACTIVE,
        );
      }

      req.authUser = {
        id: user._id.toString(),
        tenantId: user.tenantId ? user.tenantId.toString() : null,
        email: user.email,
        role: user.role,
        membershipStatus: user.membershipStatus,
        tokenVersion: user.tokenVersion,
      };

      tenantContext.update({ userId: req.authUser.id });
      next();
    } catch (err) {
      next(err);
    }
  };
}
