import mongoose, { Schema, type Document } from 'mongoose';
import {
  JOB_STATUSES,
  JOB_TYPES,
  WORK_MODES,
  type JobStatus,
  type JobType,
  type WorkMode,
} from '@alumninet/shared';
import { tenantIsolationPlugin } from '../../core/plugins/tenantIsolationPlugin.js';

export interface JobPostingDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  postedById: mongoose.Types.ObjectId;
  title: string;
  company: string;
  location: string;
  jobType: JobType;
  workMode: WorkMode;
  description: string;
  skills: string[];
  applyUrl?: string;
  referralAvailable: boolean;
  status: JobStatus;
  applicantCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const jobPostingSchema = new Schema<JobPostingDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    postedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    company: { type: String, required: true, trim: true, maxlength: 120 },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    jobType: { type: String, enum: Object.values(JOB_TYPES), required: true },
    workMode: { type: String, enum: Object.values(WORK_MODES), required: true },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    skills: { type: [String], default: [] },
    applyUrl: { type: String, trim: true },
    referralAvailable: { type: Boolean, default: true },
    status: {
      type: String,
      enum: Object.values(JOB_STATUSES),
      default: JOB_STATUSES.ACTIVE,
      required: true,
    },
    applicantCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

jobPostingSchema.index({ tenantId: 1, status: 1, createdAt: -1 });
jobPostingSchema.plugin(tenantIsolationPlugin);

export const JobPostingModel = mongoose.model<JobPostingDocument>('JobPosting', jobPostingSchema);

export interface JobApplicationDocument extends Document {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  jobId: mongoose.Types.ObjectId;
  applicantId: mongoose.Types.ObjectId;
  note: string;
  resumeUrl?: string;
  status: 'SUBMITTED' | 'REFERRED' | 'DECLINED';
  createdAt: Date;
  updatedAt: Date;
}

const jobApplicationSchema = new Schema<JobApplicationDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'JobPosting', required: true },
    applicantId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, required: true, trim: true, maxlength: 1000 },
    resumeUrl: { type: String, trim: true },
    status: {
      type: String,
      enum: ['SUBMITTED', 'REFERRED', 'DECLINED'],
      default: 'SUBMITTED',
      required: true,
    },
  },
  { timestamps: true },
);

jobApplicationSchema.index({ tenantId: 1, jobId: 1, applicantId: 1 }, { unique: true });
jobApplicationSchema.plugin(tenantIsolationPlugin);

export const JobApplicationModel = mongoose.model<JobApplicationDocument>(
  'JobApplication',
  jobApplicationSchema,
);