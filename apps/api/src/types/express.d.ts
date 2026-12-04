import type { MembershipStatus, UserRole } from '@alumninet/shared';
import type { TenantDocument } from '../modules/tenants/tenant.model.js';

declare global {
  namespace Express {
    interface Request {
      tenant?: TenantDocument;
      authUser?: {
        id: string;
        tenantId: string | null;
        email: string;
        role: UserRole;
        membershipStatus: MembershipStatus;
        tokenVersion: number;
      };
    }
  }
}

export {};
