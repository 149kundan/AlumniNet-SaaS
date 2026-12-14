import mongoose, { type FilterQuery } from 'mongoose';
import {
  JOB_STATUSES,
  USER_ROLES,
  type ApplyJobInput,
  type CreateJobInput,
  type JobApplicationDto,
  type JobPostingDto,
  type JobsQueryInput,
  type UpdateJobStatusInput,
  type UserRole,
} from '@alumninet/shared';
import { AppError } from '../../core/errors/AppError.js';
import { auditService } from '../../core/services/audit.service.js';
import type { TenantDocument } from '../tenants/tenant.model.js';
import { UserModel } from '../users/user.model.js';
import { JobApplicationModel, JobPostingModel, type JobPostingDocument } from './job.model.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const jobService = {
  async createJob(params: {
    tenant: TenantDocument;
    actorId: string;
    actorRole: UserRole;
    input: CreateJobInput;
  }): Promise<JobPostingDto> {
    const isAdmin = params.actorRole === USER_ROLES.INSTITUTION_ADMIN;
    const initialStatus =
      params.tenant.settings.moderateJobsBeforePublish && !isAdmin
        ? JOB_STATUSES.PENDING_MODERATION
        : JOB_STATUSES.ACTIVE;

    const job = await JobPostingModel.create({
      tenantId: params.tenant._id,
      postedById: new mongoose.Types.ObjectId(params.actorId),
      title: params.input.title,
      company: params.input.company,
      location: params.input.location,
      jobType: params.input.jobType,
      workMode: params.input.workMode,
      description: params.input.description,
      skills: Array.from(new Set(params.input.skills.map((s) => s.trim()).filter(Boolean))),
      applyUrl: params.input.applyUrl || undefined,
      referralAvailable: params.input.referralAvailable,
      status: initialStatus,
    });

    const poster = await UserModel.findById(params.actorId).lean();

    await auditService.record({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'JOB_POSTING_CREATED',
      targetType: 'JobPosting',
      targetId: job._id.toString(),
      metadata: { title: job.title, status: job.status },
    });

    return {
      id: job._id.toString(),
      postedBy: {
        id: params.actorId,
        fullName: poster?.profile.fullName ?? 'Alumni Member',
        company: poster?.profile.company,
        jobTitle: poster?.profile.jobTitle,
      },
      title: job.title,
      company: job.company,
      location: job.location,
      jobType: job.jobType,
      workMode: job.workMode,
      description: job.description,
      skills: job.skills,
      applyUrl: job.applyUrl,
      referralAvailable: job.referralAvailable,
      status: job.status,
      applicantCount: 0,
      hasApplied: false,
      createdAt: job.createdAt.toISOString(),
    };
  },

  async listJobs(
    query: JobsQueryInput,
    viewer: { id: string; role: UserRole },
  ): Promise<{ items: JobPostingDto[]; total: number; page: number; limit: number }> {
    const isAdmin = viewer.role === USER_ROLES.INSTITUTION_ADMIN;
    const filter: FilterQuery<JobPostingDocument> = {};

    if (query.status && isAdmin) {
      filter.status = query.status;
    } else if (!isAdmin) {
      filter.$or = [
        { status: JOB_STATUSES.ACTIVE },
        { postedById: new mongoose.Types.ObjectId(viewer.id) },
      ];
    }

    if (query.jobType) filter.jobType = query.jobType;
    if (query.workMode) filter.workMode = query.workMode;

    if (query.q) {
      const rx = { $regex: escapeRegex(query.q), $options: 'i' };
      const textFilter = {
        $or: [{ title: rx }, { company: rx }, { location: rx }, { skills: rx }],
      };
      if (filter.$or) {
        const visibilityOr = filter.$or;
        delete filter.$or;
        filter.$and = [{ $or: visibilityOr }, textFilter];
      } else {
        Object.assign(filter, textFilter);
      }
    }

    const skip = (query.page - 1) * query.limit;

    const [jobs, total] = await Promise.all([
      JobPostingModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).lean(),
      JobPostingModel.countDocuments(filter),
    ]);

    if (jobs.length === 0) {
      return { items: [], total: 0, page: query.page, limit: query.limit };
    }

    const posterIds = Array.from(new Set(jobs.map((j) => j.postedById.toString()))).map(
      (id) => new mongoose.Types.ObjectId(id),
    );
    const jobIds = jobs.map((j) => j._id);

    const [posters, myApps] = await Promise.all([
      UserModel.find({ _id: { $in: posterIds } }).lean(),
      JobApplicationModel.find({
        jobId: { $in: jobIds },
        applicantId: new mongoose.Types.ObjectId(viewer.id),
      }).lean(),
    ]);

    const posterMap = new Map(posters.map((u) => [u._id.toString(), u]));
    const appliedSet = new Set(myApps.map((a) => a.jobId.toString()));

    return {
      items: jobs.map((j) => {
        const poster = posterMap.get(j.postedById.toString());
        return {
          id: j._id.toString(),
          postedBy: {
            id: j.postedById.toString(),
            fullName: poster?.profile.fullName ?? 'Alumni Member',
            company: poster?.profile.company,
            jobTitle: poster?.profile.jobTitle,
          },
          title: j.title,
          company: j.company,
          location: j.location,
          jobType: j.jobType,
          workMode: j.workMode,
          description: j.description,
          skills: j.skills,
          applyUrl: j.applyUrl,
          referralAvailable: j.referralAvailable,
          status: j.status,
          applicantCount: j.applicantCount,
          hasApplied: appliedSet.has(j._id.toString()),
          createdAt: j.createdAt.toISOString(),
        };
      }),
      total,
      page: query.page,
      limit: query.limit,
    };
  },

  async applyToJob(params: {
    jobId: string;
    applicantId: string;
    actorRole: UserRole;
    input: ApplyJobInput;
  }): Promise<JobApplicationDto> {
    const job = await JobPostingModel.findById(params.jobId);
    if (!job || job.status !== JOB_STATUSES.ACTIVE) {
      throw AppError.notFound('Active job posting not found');
    }
    if (job.postedById.toString() === params.applicantId) {
      throw AppError.badRequest('You cannot apply to your own job posting');
    }

    const existing = await JobApplicationModel.findOne({
      jobId: job._id,
      applicantId: new mongoose.Types.ObjectId(params.applicantId),
    }).lean();

    if (existing) {
      throw AppError.conflict('You have already submitted an application/referral request for this job');
    }

    const appDoc = await JobApplicationModel.create({
      tenantId: job.tenantId,
      jobId: job._id,
      applicantId: new mongoose.Types.ObjectId(params.applicantId),
      note: params.input.note,
      resumeUrl: params.input.resumeUrl || undefined,
      status: 'SUBMITTED',
    });

    job.applicantCount += 1;
    await job.save();

    const applicant = await UserModel.findById(params.applicantId).lean();

    await auditService.record({
      actorId: params.applicantId,
      actorRole: params.actorRole,
      action: 'JOB_APPLICATION_SUBMITTED',
      targetType: 'JobApplication',
      targetId: appDoc._id.toString(),
      metadata: { jobId: job._id.toString() },
    });

    return {
      id: appDoc._id.toString(),
      jobId: job._id.toString(),
      applicant: {
        id: params.applicantId,
        fullName: applicant?.profile.fullName ?? 'Member',
        email: applicant?.email ?? '',
        department: applicant?.profile.department,
        graduationYear: applicant?.profile.graduationYear,
      },
      note: appDoc.note,
      resumeUrl: appDoc.resumeUrl,
      status: appDoc.status,
      createdAt: appDoc.createdAt.toISOString(),
    };
  },

  async listApplicationsForJob(params: {
    jobId: string;
    viewerId: string;
    viewerRole: UserRole;
  }): Promise<JobApplicationDto[]> {
    const job = await JobPostingModel.findById(params.jobId).lean();
    if (!job) {
      throw AppError.notFound('Job posting not found');
    }

    const isOwner = job.postedById.toString() === params.viewerId;
    const isAdmin = params.viewerRole === USER_ROLES.INSTITUTION_ADMIN;
    if (!isOwner && !isAdmin) {
      throw AppError.forbidden('Only the job poster or institution admin can view applicants');
    }

    const apps = await JobApplicationModel.find({ jobId: job._id })
      .sort({ createdAt: -1 })
      .lean();
    if (apps.length === 0) return [];

    const userIds = apps.map((a) => a.applicantId);
    const users = await UserModel.find({ _id: { $in: userIds } }).lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    return apps.map((a) => {
      const u = userMap.get(a.applicantId.toString());
      return {
        id: a._id.toString(),
        jobId: job._id.toString(),
        applicant: {
          id: a.applicantId.toString(),
          fullName: u?.profile.fullName ?? 'Member',
          email: u?.email ?? '',
          department: u?.profile.department,
          graduationYear: u?.profile.graduationYear,
        },
        note: a.note,
        resumeUrl: a.resumeUrl,
        status: a.status,
        createdAt: a.createdAt.toISOString(),
      };
    });
  },

  async updateJobStatus(params: {
    jobId: string;
    actorId: string;
    actorRole: UserRole;
    input: UpdateJobStatusInput;
  }) {
    const job = await JobPostingModel.findById(params.jobId);
    if (!job) {
      throw AppError.notFound('Job posting not found');
    }

    const isOwner = job.postedById.toString() === params.actorId;
    const isAdmin = params.actorRole === USER_ROLES.INSTITUTION_ADMIN;

    if (!isOwner && !isAdmin) {
      throw AppError.forbidden('You do not have permission to update this job status');
    }
    if (!isAdmin && params.input.status === JOB_STATUSES.ACTIVE && job.status === JOB_STATUSES.PENDING_MODERATION) {
      throw AppError.forbidden('Only an Institution Admin can approve a job pending moderation');
    }

    job.status = params.input.status;
    await job.save();

    await auditService.record({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'JOB_STATUS_UPDATED',
      targetType: 'JobPosting',
      targetId: job._id.toString(),
      metadata: { status: job.status },
    });

    return { id: job._id.toString(), status: job.status };
  },
};