import mongoose, { type FilterQuery } from 'mongoose';
import {
  MEMBERSHIP_STATUSES,
  USER_ROLES,
  type DirectoryQueryInput,
  type MemberProfileDto,
  type UpdateProfileInput,
  type UserRole,
} from '@alumninet/shared';
import { AppError } from '../../core/errors/AppError.js';
import { auditService } from '../../core/services/audit.service.js';
import { UserModel, type UserDocument } from './user.model.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toMemberProfileDto(
  user: UserDocument,
  viewer: { id: string; role: UserRole },
): MemberProfileDto {
  const isSelf = user._id.toString() === viewer.id;
  const isAdmin =
    viewer.role === USER_ROLES.INSTITUTION_ADMIN || viewer.role === USER_ROLES.SUPER_ADMIN;
  const canSeeEmail = isSelf || isAdmin || user.privacy.showEmailToMembers;

  return {
    id: user._id.toString(),
    ...(canSeeEmail ? { email: user.email } : {}),
    role: user.role,
    membershipStatus: user.membershipStatus,
    profile: {
      firstName: user.profile.firstName,
      lastName: user.profile.lastName,
      fullName: user.profile.fullName,
      headline: user.profile.headline,
      bio: user.profile.bio,
      avatarUrl: user.profile.avatarUrl,
      coverUrl: user.profile.coverUrl,
      graduationYear: user.profile.graduationYear,
      degree: user.profile.degree,
      department: user.profile.department,
      ...(isSelf || isAdmin ? { rollNumber: user.profile.rollNumber } : {}),
      company: user.profile.company,
      jobTitle: user.profile.jobTitle,
      industry: user.profile.industry,
      location: {
        city: user.profile.location?.city,
        country: user.profile.location?.country,
      },
      skills: user.profile.skills ?? [],
      socialLinks: {
        linkedin: user.profile.socialLinks?.linkedin,
        github: user.profile.socialLinks?.github,
        website: user.profile.socialLinks?.website,
      },
    },
    mentorship: {
      isMentor: user.mentorship.isMentor,
      isAcceptingMentees: user.mentorship.isAcceptingMentees,
      maxMentees: user.mentorship.maxMentees,
      activeMenteeCount: user.mentorship.activeMenteeCount,
      topics: user.mentorship.topics ?? [],
      mentorshipBio: user.mentorship.mentorshipBio,
    },
    privacy: {
      showEmailToMembers: user.privacy.showEmailToMembers,
      dmPolicy: user.privacy.dmPolicy,
      profileVisibility: user.privacy.profileVisibility,
    },
  };
}

export const userService = {
  async getOwnProfile(userId: string): Promise<MemberProfileDto> {
    const user = await UserModel.findOne({
      _id: new mongoose.Types.ObjectId(userId),
      deletedAt: null,
    }).lean();

    if (!user) {
      throw AppError.notFound('User profile not found');
    }

    return toMemberProfileDto(user, { id: userId, role: user.role });
  },

  async updateOwnProfile(userId: string, input: UpdateProfileInput): Promise<MemberProfileDto> {
    const user = await UserModel.findOne({
      _id: new mongoose.Types.ObjectId(userId),
      deletedAt: null,
    });

    if (!user) {
      throw AppError.notFound('User profile not found');
    }

    if (input.firstName !== undefined) user.profile.firstName = input.firstName;
    if (input.lastName !== undefined) user.profile.lastName = input.lastName;
    if (input.firstName !== undefined || input.lastName !== undefined) {
      user.profile.fullName = `${user.profile.firstName} ${user.profile.lastName}`.trim();
    }

    if (input.headline !== undefined) user.profile.headline = input.headline || undefined;
    if (input.bio !== undefined) user.profile.bio = input.bio || undefined;
    if (input.graduationYear !== undefined) {
      user.profile.graduationYear = input.graduationYear ?? undefined;
    }
    if (input.degree !== undefined) user.profile.degree = input.degree || undefined;
    if (input.department !== undefined) user.profile.department = input.department || undefined;
    if (input.rollNumber !== undefined) user.profile.rollNumber = input.rollNumber || undefined;
    if (input.company !== undefined) user.profile.company = input.company || undefined;
    if (input.jobTitle !== undefined) user.profile.jobTitle = input.jobTitle || undefined;
    if (input.industry !== undefined) user.profile.industry = input.industry || undefined;

    if (input.location) {
      if (input.location.city !== undefined) user.profile.location.city = input.location.city || undefined;
      if (input.location.country !== undefined) {
        user.profile.location.country = input.location.country || undefined;
      }
    }

    if (input.skills !== undefined) {
      user.profile.skills = Array.from(new Set(input.skills.map((s) => s.trim()).filter(Boolean)));
    }

    if (input.socialLinks) {
      if (input.socialLinks.linkedin !== undefined) {
        user.profile.socialLinks.linkedin = input.socialLinks.linkedin || undefined;
      }
      if (input.socialLinks.github !== undefined) {
        user.profile.socialLinks.github = input.socialLinks.github || undefined;
      }
      if (input.socialLinks.website !== undefined) {
        user.profile.socialLinks.website = input.socialLinks.website || undefined;
      }
    }

    if (input.mentorship) {
      if (input.mentorship.isMentor !== undefined) {
        user.mentorship.isMentor = input.mentorship.isMentor;
        if (!input.mentorship.isMentor) {
          user.mentorship.isAcceptingMentees = false;
        }
      }
      if (input.mentorship.isAcceptingMentees !== undefined) {
        user.mentorship.isAcceptingMentees =
          user.mentorship.isMentor && input.mentorship.isAcceptingMentees;
      }
      if (input.mentorship.maxMentees !== undefined) {
        user.mentorship.maxMentees = input.mentorship.maxMentees;
      }
      if (input.mentorship.topics !== undefined) {
        user.mentorship.topics = Array.from(
          new Set(input.mentorship.topics.map((t) => t.trim()).filter(Boolean)),
        );
      }
      if (input.mentorship.mentorshipBio !== undefined) {
        user.mentorship.mentorshipBio = input.mentorship.mentorshipBio || undefined;
      }
    }

    if (input.privacy) {
      if (input.privacy.showEmailToMembers !== undefined) {
        user.privacy.showEmailToMembers = input.privacy.showEmailToMembers;
      }
      if (input.privacy.dmPolicy !== undefined) {
        user.privacy.dmPolicy = input.privacy.dmPolicy;
      }
      if (input.privacy.profileVisibility !== undefined) {
        user.privacy.profileVisibility = input.privacy.profileVisibility;
      }
    }

    await user.save();

    await auditService.record({
      actorId: userId,
      actorRole: user.role,
      action: 'PROFILE_UPDATED',
      targetType: 'User',
      targetId: userId,
    });

    return toMemberProfileDto(user, { id: userId, role: user.role });
  },

  async searchDirectory(
    query: DirectoryQueryInput,
    viewer: { id: string; role: UserRole },
  ): Promise<{ items: MemberProfileDto[]; total: number; page: number; limit: number }> {
    const filter: FilterQuery<UserDocument> = {
      deletedAt: null,
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      role: query.role ? query.role : { $in: [USER_ROLES.ALUMNI, USER_ROLES.STUDENT] },
    };

    // Enforce profileVisibility: students cannot see profiles marked ALUMNI_ONLY
    if (viewer.role === USER_ROLES.STUDENT) {
      filter['privacy.profileVisibility'] = 'ALL_MEMBERS';
    }

    if (query.graduationYear !== undefined) {
      filter['profile.graduationYear'] = query.graduationYear;
    }

    if (query.department) {
      filter['profile.department'] = {
        $regex: escapeRegex(query.department),
        $options: 'i',
      };
    }

    if (query.company) {
      filter['profile.company'] = {
        $regex: escapeRegex(query.company),
        $options: 'i',
      };
    }

    if (query.skill) {
      filter['profile.skills'] = {
        $elemMatch: { $regex: `^${escapeRegex(query.skill)}$`, $options: 'i' },
      };
    }

    if (query.mentorsOnly) {
      filter['mentorship.isMentor'] = true;
      filter['mentorship.isAcceptingMentees'] = true;
    }

    if (query.q) {
      const rx = { $regex: escapeRegex(query.q), $options: 'i' };
      filter.$or = [
        { 'profile.fullName': rx },
        { 'profile.headline': rx },
        { 'profile.company': rx },
        { 'profile.department': rx },
        { 'profile.skills': rx },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [users, total] = await Promise.all([
      UserModel.find(filter)
        .sort({ 'profile.fullName': 1, _id: 1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      UserModel.countDocuments(filter),
    ]);

    return {
      items: users.map((u) => toMemberProfileDto(u, viewer)),
      total,
      page: query.page,
      limit: query.limit,
    };
  },

  async getMemberById(
    targetUserId: string,
    viewer: { id: string; role: UserRole },
  ): Promise<MemberProfileDto> {
    const user = await UserModel.findOne({
      _id: new mongoose.Types.ObjectId(targetUserId),
      deletedAt: null,
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
    }).lean();

    if (!user) {
      throw AppError.notFound('Member not found');
    }

    if (
      viewer.role === USER_ROLES.STUDENT &&
      user.privacy.profileVisibility === 'ALUMNI_ONLY' &&
      user._id.toString() !== viewer.id
    ) {
      throw AppError.forbidden('This member profile is visible to alumni only');
    }

    return toMemberProfileDto(user, viewer);
  },
};