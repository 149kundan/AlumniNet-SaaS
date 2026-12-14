import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.js';

export const MENTORSHIP_STATUSES = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
} as const;

export type MentorshipStatus = (typeof MENTORSHIP_STATUSES)[keyof typeof MENTORSHIP_STATUSES];

export const mentorSearchQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  topic: z.string().trim().max(50).optional(),
});

export const createMentorshipRequestSchema = z
  .object({
    mentorId: objectIdSchema,
    topic: z.string().trim().min(2).max(80),
    goals: z.string().trim().min(10).max(1000),
    message: z.string().trim().max(1000).optional(),
  })
  .strict();

export const respondMentorshipRequestSchema = z
  .object({
    status: z.enum([
      MENTORSHIP_STATUSES.ACCEPTED,
      MENTORSHIP_STATUSES.DECLINED,
      MENTORSHIP_STATUSES.CANCELLED,
      MENTORSHIP_STATUSES.COMPLETED,
    ]),
    mentorResponseNote: z.string().trim().max(600).optional(),
  })
  .strict();

export type MentorSearchQueryInput = z.infer<typeof mentorSearchQuerySchema>;
export type CreateMentorshipRequestInput = z.infer<typeof createMentorshipRequestSchema>;
export type RespondMentorshipRequestInput = z.infer<typeof respondMentorshipRequestSchema>;