import type { MentorshipStatus } from '../schemas/mentorship.js';

export interface MentorshipParticipantSummary {
  id: string;
  fullName: string;
  headline?: string;
  company?: string;
  jobTitle?: string;
  department?: string;
  graduationYear?: number;
}

export interface MentorshipRequestDto {
  id: string;
  mentor: MentorshipParticipantSummary;
  mentee: MentorshipParticipantSummary;
  topic: string;
  goals: string;
  message?: string;
  status: MentorshipStatus;
  mentorResponseNote?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}