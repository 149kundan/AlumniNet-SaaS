import mongoose, { type FilterQuery } from 'mongoose';
import {
  MEMBERSHIP_STATUSES,
  MENTORSHIP_STATUSES,
  USER_ROLES,
  type CreateMentorshipRequestInput,
  type MemberProfileDto,
  type MentorSearchQueryInput,
  type MentorshipParticipantSummary,
  type MentorshipRequestDto,
  type RespondMentorshipRequestInput,
  type UserRole,
} from '@alumninet/shared';
import { AppError } from '../../core/errors/AppError.js';
import { auditService } from '../../core/services/audit.service.js';
import { UserModel, type UserDocument } from '../users/user.model.js';
import { MentorshipRequestModel, type MentorshipRequestDocument } from './mentorship.model.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toParticipantSummary(user: UserDocument): MentorshipParticipantSummary {
  return {
    id: user._id.toString(),
    fullName: user.profile.fullName,
    headline: user.profile.headline,
    company: user.profile.company,
    jobTitle: user.profile.jobTitle,
    department: user.profile.department,
    graduationYear: user.profile.graduationYear,
  };
}

function toMentorCardDto(user: UserDocument): MemberProfileDto {
  return {
    id: user._id.toString(),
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

export const mentorshipService = {
  async listMentors(
    query: MentorSearchQueryInput,
    viewerRole: UserRole,
  ): Promise<{ items: MemberProfileDto[]; total: number; page: number; limit: number }> {
    const filter: FilterQuery<UserDocument> = {
      deletedAt: null,
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      role: USER_ROLES.ALUMNI,
      'mentorship.isMentor': true,
    };

    if (viewerRole === USER_ROLES.STUDENT) {
      filter['privacy.profileVisibility'] = 'ALL_MEMBERS';
    }

    if (query.topic) {
      filter['mentorship.topics'] = {
        $elemMatch: { $regex: escapeRegex(query.topic), $options: 'i' },
      };
    }

    if (query.q) {
      const rx = { $regex: escapeRegex(query.q), $options: 'i' };
      filter.$or = [
        { 'profile.fullName': rx },
        { 'profile.company': rx },
        { 'profile.headline': rx },
        { 'mentorship.topics': rx },
        { 'profile.skills': rx },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [mentors, total] = await Promise.all([
      UserModel.find(filter)
        .sort({ 'mentorship.isAcceptingMentees': -1, 'profile.fullName': 1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      UserModel.countDocuments(filter),
    ]);

    return {
      items: mentors.map(toMentorCardDto),
      total,
      page: query.page,
      limit: query.limit,
    };
  },

  async createRequest(params: {
    menteeId: string;
    input: CreateMentorshipRequestInput;
  }): Promise<MentorshipRequestDto> {
    if (params.menteeId === params.input.mentorId) {
      throw AppError.badRequest('You cannot request mentorship from yourself');
    }

    const [mentee, mentor] = await Promise.all([
      UserModel.findOne({
        _id: new mongoose.Types.ObjectId(params.menteeId),
        deletedAt: null,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      }).lean(),
      UserModel.findOne({
        _id: new mongoose.Types.ObjectId(params.input.mentorId),
        deletedAt: null,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        role: USER_ROLES.ALUMNI,
      }).lean(),
    ]);

    if (!mentee) {
      throw AppError.notFound('Mentee account not found');
    }
    if (!mentor) {
      throw AppError.notFound('Selected alumni mentor was not found in this institution');
    }
    if (!mentor.mentorship.isMentor || !mentor.mentorship.isAcceptingMentees) {
      throw AppError.badRequest('This alumni mentor is not currently accepting new mentees');
    }
    if (mentor.mentorship.activeMenteeCount >= mentor.mentorship.maxMentees) {
      throw AppError.badRequest('This mentor has reached their maximum active mentee capacity');
    }

    const existingActive = await MentorshipRequestModel.findOne({
      mentorId: mentor._id,
      menteeId: mentee._id,
      status: { $in: [MENTORSHIP_STATUSES.PENDING, MENTORSHIP_STATUSES.ACCEPTED] },
    }).lean();

    if (existingActive) {
      throw AppError.conflict('You already have a pending or active mentorship with this mentor');
    }

    const created = await MentorshipRequestModel.create({
      tenantId: mentee.tenantId,
      mentorId: mentor._id,
      menteeId: mentee._id,
      topic: params.input.topic,
      goals: params.input.goals,
      message: params.input.message || undefined,
      status: MENTORSHIP_STATUSES.PENDING,
    });

    await auditService.record({
      actorId: params.menteeId,
      actorRole: mentee.role,
      action: 'MENTORSHIP_REQUEST_CREATED',
      targetType: 'MentorshipRequest',
      targetId: created._id.toString(),
      metadata: { mentorId: mentor._id.toString(), topic: created.topic },
    });

    return {
      id: created._id.toString(),
      mentor: toParticipantSummary(mentor),
      mentee: toParticipantSummary(mentee),
      topic: created.topic,
      goals: created.goals,
      message: created.message,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  },

  async listMyRequests(userId: string): Promise<MentorshipRequestDto[]> {
    const objectId = new mongoose.Types.ObjectId(userId);
    const requests = await MentorshipRequestModel.find({
      $or: [{ mentorId: objectId }, { menteeId: objectId }],
    })
      .sort({ createdAt: -1 })
      .lean();

    if (requests.length === 0) return [];

    const userIds = Array.from(
      new Set(
        requests.flatMap((r) => [r.mentorId.toString(), r.menteeId.toString()]),
      ),
    ).map((id) => new mongoose.Types.ObjectId(id));

    const users = await UserModel.find({ _id: { $in: userIds } }).lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    return requests.map((reqDoc) => {
      const mentor = userMap.get(reqDoc.mentorId.toString());
      const mentee = userMap.get(reqDoc.menteeId.toString());
      return {
        id: reqDoc._id.toString(),
        mentor: mentor
          ? toParticipantSummary(mentor)
          : { id: reqDoc.mentorId.toString(), fullName: 'Former Member' },
        mentee: mentee
          ? toParticipantSummary(mentee)
          : { id: reqDoc.menteeId.toString(), fullName: 'Former Member' },
        topic: reqDoc.topic,
        goals: reqDoc.goals,
        message: reqDoc.message,
        status: reqDoc.status,
        mentorResponseNote: reqDoc.mentorResponseNote,
        createdAt: reqDoc.createdAt.toISOString(),
        updatedAt: reqDoc.updatedAt.toISOString(),
        completedAt: reqDoc.completedAt?.toISOString(),
      };
    });
  },

  async respondToRequest(params: {
    requestId: string;
    actorId: string;
    actorRole: UserRole;
    input: RespondMentorshipRequestInput;
  }): Promise<MentorshipRequestDto> {
    const doc = await MentorshipRequestModel.findOne({
      _id: new mongoose.Types.ObjectId(params.requestId),
    });

    if (!doc) {
      throw AppError.notFound('Mentorship request not found');
    }

    const isMentor = doc.mentorId.toString() === params.actorId;
    const isMentee = doc.menteeId.toString() === params.actorId;

    if (!isMentor && !isMentee) {
      throw AppError.forbidden('You are not a participant in this mentorship request');
    }

    const nextStatus = params.input.status;

    if (nextStatus === MENTORSHIP_STATUSES.ACCEPTED || nextStatus === MENTORSHIP_STATUSES.DECLINED) {
      if (!isMentor) {
        throw AppError.forbidden('Only the selected mentor can accept or decline this request');
      }
      if (doc.status !== MENTORSHIP_STATUSES.PENDING) {
        throw AppError.badRequest('Only pending requests can be accepted or declined');
      }
    } else if (nextStatus === MENTORSHIP_STATUSES.CANCELLED) {
      if (doc.status !== MENTORSHIP_STATUSES.PENDING) {
        throw AppError.badRequest('Only pending requests can be cancelled');
      }
    } else if (nextStatus === MENTORSHIP_STATUSES.COMPLETED) {
      if (doc.status !== MENTORSHIP_STATUSES.ACCEPTED) {
        throw AppError.badRequest('Only active accepted mentorships can be marked completed');
      }
    }

    const mentor = await UserModel.findById(doc.mentorId);
    const mentee = await UserModel.findById(doc.menteeId).lean();

    if (!mentor || !mentee) {
      throw AppError.notFound('Mentorship participant no longer exists');
    }

    if (nextStatus === MENTORSHIP_STATUSES.ACCEPTED) {
      if (mentor.mentorship.activeMenteeCount >= mentor.mentorship.maxMentees) {
        throw AppError.badRequest('You have already reached your maximum active mentee limit');
      }
      mentor.mentorship.activeMenteeCount += 1;
      await mentor.save();
    } else if (nextStatus === MENTORSHIP_STATUSES.COMPLETED) {
      mentor.mentorship.activeMenteeCount = Math.max(0, mentor.mentorship.activeMenteeCount - 1);
      await mentor.save();
      doc.completedAt = new Date();
    }

    doc.status = nextStatus;
    if (params.input.mentorResponseNote !== undefined && isMentor) {
      doc.mentorResponseNote = params.input.mentorResponseNote || undefined;
    }
    await doc.save();

    await auditService.record({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'MENTORSHIP_STATUS_UPDATED',
      targetType: 'MentorshipRequest',
      targetId: doc._id.toString(),
      metadata: { status: nextStatus },
    });

    return {
      id: doc._id.toString(),
      mentor: toParticipantSummary(mentor),
      mentee: toParticipantSummary(mentee),
      topic: doc.topic,
      goals: doc.goals,
      message: doc.message,
      status: doc.status,
      mentorResponseNote: doc.mentorResponseNote,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      completedAt: doc.completedAt?.toISOString(),
    };
  },
};