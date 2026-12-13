import type { MembershipStatus, UserRole } from '../constants/roles.js';

export interface MemberProfileDto {
  id: string;
  email?: string; // Included only when viewing own profile, admin, or privacy.showEmailToMembers === true
  role: UserRole;
  membershipStatus: MembershipStatus;
  profile: {
    firstName: string;
    lastName: string;
    fullName: string;
    headline?: string;
    bio?: string;
    avatarUrl?: string;
    coverUrl?: string;
    graduationYear?: number;
    degree?: string;
    department?: string;
    rollNumber?: string;
    company?: string;
    jobTitle?: string;
    industry?: string;
    location: {
      city?: string;
      country?: string;
    };
    skills: string[];
    socialLinks: {
      linkedin?: string;
      github?: string;
      website?: string;
    };
  };
  mentorship: {
    isMentor: boolean;
    isAcceptingMentees: boolean;
    maxMentees: number;
    activeMenteeCount: number;
    topics: string[];
    mentorshipBio?: string;
  };
  privacy: {
    showEmailToMembers: boolean;
    dmPolicy: 'ANY_MEMBER' | 'CONNECTIONS_ONLY' | 'NO_STUDENTS';
    profileVisibility: 'ALL_MEMBERS' | 'ALUMNI_ONLY';
  };
}