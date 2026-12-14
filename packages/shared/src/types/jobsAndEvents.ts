import type { EventMode, JobStatus, JobType, WorkMode } from '../schemas/jobsAndEvents.js';

export interface JobPostingDto {
  id: string;
  postedBy: {
    id: string;
    fullName: string;
    company?: string;
    jobTitle?: string;
  };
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
  hasApplied: boolean;
  createdAt: string;
}

export interface JobApplicationDto {
  id: string;
  jobId: string;
  applicant: {
    id: string;
    fullName: string;
    email: string;
    department?: string;
    graduationYear?: number;
  };
  note: string;
  resumeUrl?: string;
  status: 'SUBMITTED' | 'REFERRED' | 'DECLINED';
  createdAt: string;
}

export interface InstitutionEventDto {
  id: string;
  organizer: {
    id: string;
    fullName: string;
    role: string;
  };
  title: string;
  description: string;
  mode: EventMode;
  locationOrLink: string;
  startsAt: string;
  endsAt: string;
  maxAttendees?: number;
  goingCount: number;
  interestedCount: number;
  myRsvpStatus: 'GOING' | 'INTERESTED' | null;
  createdAt: string;
}