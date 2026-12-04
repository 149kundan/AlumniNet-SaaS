import mongoose, { Schema } from 'mongoose';
import {
  MEMBERSHIP_STATUSES,
  USER_ROLES,
  type MembershipStatus,
  type UserRole,
} from '@alumninet/shared';
import { tenantIsolationPlugin } from '../../core/plugins/tenantIsolationPlugin.js';

export interface UserDocument {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId | null;
  email: string;
  passwordHash: string;
  role: UserRole;
  membershipStatus: MembershipStatus;
  emailVerifiedAt?: Date;
  verifiedAt?: Date;
  verifiedBy?: mongoose.Types.ObjectId;
  tokenVersion: number;
  lastLoginAt?: Date;
  profile: {
    firstName: string;
    lastName: string;
    fullName: string;
    headline?: string;
    bio?: string;
    avatarPublicId?: string;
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
  notificationPreferences: {
    emailOnConnectionRequest: boolean;
    emailOnMentorshipUpdate: boolean;
    emailOnJobStatus: boolean;
    emailOnEventReminder: boolean;
  };
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      default: null,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
    },
    membershipStatus: {
      type: String,
      enum: Object.values(MEMBERSHIP_STATUSES),
      default: MEMBERSHIP_STATUSES.PENDING_EMAIL,
    },
    emailVerifiedAt: { type: Date },
    verifiedAt: { type: Date },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    profile: {
      firstName: { type: String, required: true, trim: true },
      lastName: { type: String, required: true, trim: true },
      fullName: { type: String, required: true, trim: true },
      headline: { type: String, trim: true },
      bio: { type: String, trim: true },
      avatarPublicId: { type: String },
      avatarUrl: { type: String },
      coverUrl: { type: String },
      graduationYear: { type: Number },
      degree: { type: String, trim: true },
      department: { type: String, trim: true },
      rollNumber: { type: String, trim: true },
      company: { type: String, trim: true },
      jobTitle: { type: String, trim: true },
      industry: { type: String, trim: true },
      location: {
        city: { type: String, trim: true },
        country: { type: String, trim: true },
      },
      skills: { type: [String], default: [] },
      socialLinks: {
        linkedin: { type: String, trim: true },
        github: { type: String, trim: true },
        website: { type: String, trim: true },
      },
    },
    mentorship: {
      isMentor: { type: Boolean, default: false },
      isAcceptingMentees: { type: Boolean, default: false },
      maxMentees: { type: Number, default: 3, min: 1, max: 10 },
      activeMenteeCount: { type: Number, default: 0, min: 0 },
      topics: { type: [String], default: [] },
      mentorshipBio: { type: String },
    },
    privacy: {
      showEmailToMembers: { type: Boolean, default: false },
      dmPolicy: {
        type: String,
        enum: ['ANY_MEMBER', 'CONNECTIONS_ONLY', 'NO_STUDENTS'],
        default: 'ANY_MEMBER',
      },
      profileVisibility: {
        type: String,
        enum: ['ALL_MEMBERS', 'ALUMNI_ONLY'],
        default: 'ALL_MEMBERS',
      },
    },
    notificationPreferences: {
      emailOnConnectionRequest: { type: Boolean, default: true },
      emailOnMentorshipUpdate: { type: Boolean, default: true },
      emailOnJobStatus: { type: Boolean, default: true },
      emailOnEventReminder: { type: Boolean, default: true },
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' },
);

userSchema.plugin(tenantIsolationPlugin, { allowNullTenant: true });

userSchema.index({ tenantId: 1, email: 1 }, { unique: true });
userSchema.index({ tenantId: 1, membershipStatus: 1, role: 1 });
userSchema.index({ tenantId: 1, 'profile.graduationYear': 1, 'profile.department': 1 });
userSchema.index({ tenantId: 1, 'mentorship.isMentor': 1, 'mentorship.isAcceptingMentees': 1 });
userSchema.index({
  'profile.fullName': 'text',
  'profile.company': 'text',
  'profile.headline': 'text',
  'profile.skills': 'text',
});

export const UserModel = mongoose.model<UserDocument>('User', userSchema);
