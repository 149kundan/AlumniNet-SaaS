import { z } from 'zod';
import { paginationQuerySchema, safeHttpUrlSchema } from './common.js';

export const JOB_TYPES = {
  FULL_TIME: 'FULL_TIME',
  INTERNSHIP: 'INTERNSHIP',
  PART_TIME: 'PART_TIME',
  CONTRACT: 'CONTRACT',
} as const;

export type JobType = (typeof JOB_TYPES)[keyof typeof JOB_TYPES];

export const WORK_MODES = {
  ONSITE: 'ONSITE',
  HYBRID: 'HYBRID',
  REMOTE: 'REMOTE',
} as const;

export type WorkMode = (typeof WORK_MODES)[keyof typeof WORK_MODES];

export const JOB_STATUSES = {
  PENDING_MODERATION: 'PENDING_MODERATION',
  ACTIVE: 'ACTIVE',
  CLOSED: 'CLOSED',
  REJECTED: 'REJECTED',
} as const;

export type JobStatus = (typeof JOB_STATUSES)[keyof typeof JOB_STATUSES];

export const createJobSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    company: z.string().trim().min(2).max(120),
    location: z.string().trim().min(2).max(120),
    jobType: z.enum([
      JOB_TYPES.FULL_TIME,
      JOB_TYPES.INTERNSHIP,
      JOB_TYPES.PART_TIME,
      JOB_TYPES.CONTRACT,
    ]),
    workMode: z.enum([WORK_MODES.ONSITE, WORK_MODES.HYBRID, WORK_MODES.REMOTE]),
    description: z.string().trim().min(20).max(4000),
    skills: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    applyUrl: z.union([safeHttpUrlSchema, z.literal('')]).optional(),
    referralAvailable: z.boolean().default(true),
  })
  .strict();

export const jobsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  jobType: z
    .enum([JOB_TYPES.FULL_TIME, JOB_TYPES.INTERNSHIP, JOB_TYPES.PART_TIME, JOB_TYPES.CONTRACT])
    .optional(),
  workMode: z.enum([WORK_MODES.ONSITE, WORK_MODES.HYBRID, WORK_MODES.REMOTE]).optional(),
  status: z
    .enum([
      JOB_STATUSES.PENDING_MODERATION,
      JOB_STATUSES.ACTIVE,
      JOB_STATUSES.CLOSED,
      JOB_STATUSES.REJECTED,
    ])
    .optional(),
});

export const applyJobSchema = z
  .object({
    note: z.string().trim().min(10).max(1000),
    resumeUrl: z.union([safeHttpUrlSchema, z.literal('')]).optional(),
  })
  .strict();

export const updateJobStatusSchema = z
  .object({
    status: z.enum([JOB_STATUSES.ACTIVE, JOB_STATUSES.CLOSED, JOB_STATUSES.REJECTED]),
  })
  .strict();

export const EVENT_MODES = {
  IN_PERSON: 'IN_PERSON',
  VIRTUAL: 'VIRTUAL',
  HYBRID: 'HYBRID',
} as const;

export type EventMode = (typeof EVENT_MODES)[keyof typeof EVENT_MODES];

export const createEventSchema = z
  .object({
    title: z.string().trim().min(3).max(140),
    description: z.string().trim().min(15).max(4000),
    mode: z.enum([EVENT_MODES.IN_PERSON, EVENT_MODES.VIRTUAL, EVENT_MODES.HYBRID]),
    locationOrLink: z.string().trim().min(2).max(300),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    maxAttendees: z.coerce.number().int().min(1).max(5000).nullable().optional(),
  })
  .strict();

export const rsvpEventSchema = z
  .object({
    status: z.enum(['GOING', 'INTERESTED', 'CANCELLED']),
  })
  .strict();

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type JobsQueryInput = z.infer<typeof jobsQuerySchema>;
export type ApplyJobInput = z.infer<typeof applyJobSchema>;
export type UpdateJobStatusInput = z.infer<typeof updateJobStatusSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type RsvpEventInput = z.infer<typeof rsvpEventSchema>;