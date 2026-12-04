import type { MembershipStatus, Permission, UserRole } from '../constants/roles.js';
import type { PlanCode, PlanFeatures } from '../constants/plans.js';

export interface PublicTenantDto {
  id: string;
  name: string;
  slug: string;
  branding: {
    logoUrl?: string;
    bannerUrl?: string;
    primaryColor: string;
    accentColor: string;
    welcomeMessage?: string;
  };
  allowedEmailDomains: string[];
  autoApproveMatchingDomains: boolean;
  features: PlanFeatures;
  planCode: PlanCode;
}

export interface AuthUserDto {
  id: string;
  tenantId: string | null;
  email: string;
  role: UserRole;
  membershipStatus: MembershipStatus;
  permissions: readonly Permission[];
  profile: {
    firstName: string;
    lastName: string;
    fullName: string;
    avatarUrl?: string;
    headline?: string;
    graduationYear?: number;
    department?: string;
  };
}

export interface AuthSessionResponseDto {
  accessToken: string;
  user: AuthUserDto;
}
