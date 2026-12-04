import jwt from 'jsonwebtoken';
import type { UserRole } from '@alumninet/shared';
import { env } from '../../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  tenantId: string | null;
  role: UserRole;
  tokenVersion: number;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    issuer: 'alumninet-api',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'alumninet-api',
  }) as AccessTokenPayload;
}
