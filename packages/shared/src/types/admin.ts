import type { PlanCode } from '../constants/plans.js';
import type { MembershipStatus, UserRole } from '../constants/roles.js';

export interface InstitutionOverviewDto {
  tenant: {
    id: string;
    name: string;
    slug: string;
    status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_SETUP';
    allowedEmailDomains: string[];
    autoApproveMatchingDomains: boolean;
    branding: {
      logoUrl?: string;
      bannerUrl?: string;
      primaryColor: string;
      accentColor: string;
      welcomeMessage?: string;
    };
    settings: {
      studentDirectoryAccess: boolean;
      moderateJobsBeforePublish: boolean;
      allowStudentColdDMs: boolean;
    };
  };
  subscription: {
    planCode: PlanCode;
    status: string;
    maxActiveUsers: number;
  };
  metrics: {
    totalMembers: number;
    activeAlumni: number;
    activeStudents: number;
    pendingApprovalCount: number;
    activeMentorsCount: number;
  };
}

export interface AdminMemberItemDto {
  id: string;
  email: string;
  role: UserRole;
  membershipStatus: MembershipStatus;
  fullName: string;
  department?: string;
  graduationYear?: number;
  company?: string;
  createdAt: string;
}

export interface PlatformOverviewDto {
  metrics: {
    totalTenants: number;
    activeTenants: number;
    suspendedTenants: number;
    totalPlatformUsers: number;
  };
}