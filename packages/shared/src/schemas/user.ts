import { z } from 'zod';
import { USER_ROLES } from '../constants/roles.js';
import { paginationQuerySchema, safeHttpUrlSchema } from './common.js';

const optionalUrlSchema = z.union([safeHttpUrlSchema, z.literal('')]).optional();

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
    headline: z.string().trim().max(160).optional(),
    bio: z.string().trim().max(2000).optional(),
    graduationYear: z.coerce.number().int().min(1940).max(2040).nullable().optional(),
    degree: z.string().trim().max(100).optional(),
    department: z.string().trim().max(100).optional(),
    rollNumber: z.string().trim().max(50).optional(),
    company: z.string().trim().max(120).optional(),
    jobTitle: z.string().trim().max(120).optional(),
    industry: z.string().trim().max(100).optional(),
    location: z
      .object({
        city: z.string().trim().max(80).optional(),
        country: z.string().trim().max(80).optional(),
      })
      .optional(),
    skills: z.array(z.string().trim().min(1).max(40)).max(25).optional(),
    socialLinks: z
      .object({
        linkedin: optionalUrlSchema,
        github: optionalUrlSchema,
        website: optionalUrlSchema,
      })
      .optional(),
    mentorship: z
      .object({
        isMentor: z.boolean().optional(),
        isAcceptingMentees: z.boolean().optional(),
        maxMentees: z.coerce.number().int().min(1).max(10).optional(),
        topics: z.array(z.string().trim().min(1).max(50)).max(15).optional(),
        mentorshipBio: z.string().trim().max(1000).optional(),
      })
      .optional(),
    privacy: z
      .object({
        showEmailToMembers: z.boolean().optional(),
        dmPolicy: z.enum(['ANY_MEMBER', 'CONNECTIONS_ONLY', 'NO_STUDENTS']).optional(),
        profileVisibility: z.enum(['ALL_MEMBERS', 'ALUMNI_ONLY']).optional(),
      })
      .optional(),
  })
  .strict();

export const directoryQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum([USER_ROLES.ALUMNI, USER_ROLES.STUDENT]).optional(),
  graduationYear: z.coerce.number().int().min(1940).max(2040).optional(),
  department: z.string().trim().max(100).optional(),
  company: z.string().trim().max(120).optional(),
  skill: z.string().trim().max(40).optional(),
  mentorsOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type DirectoryQueryInput = z.infer<typeof directoryQuerySchema>;