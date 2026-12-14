import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Plus,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  JOB_STATUSES,
  JOB_TYPES,
  USER_ROLES,
  WORK_MODES,
  type ApiResponse,
  type JobApplicationDto,
  type JobPostingDto,
  type JobStatus,
  type JobType,
  type WorkMode,
} from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { apiRequest, getAccessToken, getTenantSlug } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

async function fetchJobs(params: {
  q: string;
  jobType: string;
  workMode: string;
}): Promise<JobPostingDto[]> {
  const searchParams = new URLSearchParams({ limit: '30' });
  if (params.q.trim()) searchParams.set('q', params.q.trim());
  if (params.jobType) searchParams.set('jobType', params.jobType);
  if (params.workMode) searchParams.set('workMode', params.workMode);

  const headers: Record<string, string> = {
    'X-Tenant-Slug': getTenantSlug(),
  };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/jobs?${searchParams.toString()}`, {
    headers,
    credentials: 'include',
  });
  const json = (await res.json()) as ApiResponse<JobPostingDto[]>;
  if (!res.ok || !json.success) {
    throw new Error(!json.success ? json.error.message : 'Failed to load job postings');
  }
  return json.data;
}

export function JobsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canPostJob =
    user?.role === USER_ROLES.ALUMNI || user?.role === USER_ROLES.INSTITUTION_ADMIN;
  const isAdmin = user?.role === USER_ROLES.INSTITUTION_ADMIN;

  // Search & Filter State
  const [q, setQ] = useState('');
  const [jobType, setJobType] = useState('');
  const [workMode, setWorkMode] = useState('');

  // Post Job Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('');
  const [newJobType, setNewJobType] = useState<JobType>(JOB_TYPES.FULL_TIME);
  const [newWorkMode, setNewWorkMode] = useState<WorkMode>(WORK_MODES.HYBRID);
  const [description, setDescription] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [applyUrl, setApplyUrl] = useState('');
  const [referralAvailable, setReferralAvailable] = useState(true);
  const [createError, setCreateError] = useState<string | null>(null);

  // Apply / Referral Modal State
  const [applyTarget, setApplyTarget] = useState<JobPostingDto | null>(null);
  const [applyNote, setApplyNote] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [applyError, setApplyError] = useState<string | null>(null);

  // View Applicants Modal State (for Job Poster / Admin)
  const [inspectJob, setInspectJob] = useState<JobPostingDto | null>(null);

  const { data: jobs, isLoading, error } = useQuery({
    queryKey: ['jobs', { q, jobType, workMode }],
    queryFn: () => fetchJobs({ q, jobType, workMode }),
  });

  const { data: applicants, isLoading: applicantsLoading } = useQuery({
    queryKey: ['jobs', inspectJob?.id, 'applications'],
    queryFn: () => apiRequest<JobApplicationDto[]>(`/jobs/${inspectJob!.id}/applications`),
    enabled: Boolean(inspectJob),
  });

  const createJobMutation = useMutation({
    mutationFn: () =>
      apiRequest<JobPostingDto>('/jobs', {
        method: 'POST',
        body: JSON.stringify({
          title,
          company,
          location,
          jobType: newJobType,
          workMode: newWorkMode,
          description,
          skills: skillsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          ...(applyUrl.trim() ? { applyUrl: applyUrl.trim() } : {}),
          referralAvailable,
        }),
      }),
    onSuccess: async () => {
      setShowCreateModal(false);
      setTitle('');
      setCompany('');
      setLocation('');
      setDescription('');
      setSkillsText('');
      setApplyUrl('');
      setCreateError(null);
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err: unknown) => {
      setCreateError(err instanceof Error ? err.message : 'Unable to publish job posting');
    },
  });

  const applyMutation = useMutation({
    mutationFn: () =>
      apiRequest<JobApplicationDto>(`/jobs/${applyTarget!.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({
          note: applyNote,
          ...(resumeUrl.trim() ? { resumeUrl: resumeUrl.trim() } : {}),
        }),
      }),
    onSuccess: async () => {
      setApplyTarget(null);
      setApplyNote('');
      setResumeUrl('');
      setApplyError(null);
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: (err: unknown) => {
      setApplyError(err instanceof Error ? err.message : 'Unable to submit application');
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ jobId, status }: { jobId: string; status: JobStatus }) =>
      apiRequest(`/jobs/${jobId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    createJobMutation.mutate();
  };

  const handleApplySubmit = (e: FormEvent) => {
    e.preventDefault();
    setApplyError(null);
    applyMutation.mutate();
  };

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Jobs &amp; Alumni Referrals</h1>
          <p className="text-sm text-muted-foreground">
            Explore full-time roles and internships shared by verified alumni recruiters.
          </p>
        </div>
        {canPostJob && (
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus className="h-4 w-4" />
            Post Opportunity
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by role title, company, location, or skill..."
              className="pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter by job type"
            value={jobType}
            onChange={(e) => setJobType(e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
          >
            <option value="">All Job Types</option>
            <option value={JOB_TYPES.FULL_TIME}>Full-Time</option>
            <option value={JOB_TYPES.INTERNSHIP}>Internship</option>
            <option value={JOB_TYPES.PART_TIME}>Part-Time</option>
            <option value={JOB_TYPES.CONTRACT}>Contract</option>
          </select>
          <select
            aria-label="Filter by work mode"
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value)}
            className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
          >
            <option value="">All Work Modes</option>
            <option value={WORK_MODES.REMOTE}>Remote</option>
            <option value={WORK_MODES.HYBRID}>Hybrid</option>
            <option value={WORK_MODES.ONSITE}>On-Site</option>
          </select>
        </CardContent>
      </Card>

      {/* Listings */}
      {isLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading job opportunities...
        </div>
      ) : error ? (
        <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          {error instanceof Error ? error.message : 'Unable to load job postings'}
        </div>
      ) : !jobs || jobs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Briefcase className="mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">No job postings match your filters</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try clearing your search filters or check back soon for new alumni opportunities.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.map((job) => {
            const isOwner = job.postedBy.id === user?.id;
            const canManage = isOwner || isAdmin;
            return (
              <Card key={job.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">{job.title}</CardTitle>
                      <CardDescription className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <Building2 className="h-3.5 w-3.5 text-primary" />
                          {job.company}
                        </span>
                        <span>&bull;</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {job.location} ({job.workMode})
                        </span>
                      </CardDescription>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-semibold">
                        {job.jobType.replace('_', ' ')}
                      </span>
                      {job.status !== JOB_STATUSES.ACTIVE && (
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                          {job.status}
                        </span>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                    {job.description}
                  </p>

                  {job.referralAvailable && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                      <Sparkles className="h-3 w-3" />
                      Alumni Referral Available
                    </div>
                  )}

                  {job.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {job.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded border border-border bg-secondary/60 px-2 py-0.5 text-[11px]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>
                      Posted by <strong className="text-foreground">{job.postedBy.fullName}</strong>
                    </span>
                    <span>{job.applicantCount} applicant{job.applicantCount === 1 ? '' : 's'}</span>
                  </div>

                  {/* Card Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!isOwner && job.status === JOB_STATUSES.ACTIVE && (
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={job.hasApplied}
                        onClick={() => {
                          setApplyTarget(job);
                          setApplyNote('');
                          setResumeUrl('');
                          setApplyError(null);
                        }}
                      >
                        {job.hasApplied ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            Applied / Referral Requested
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            {job.referralAvailable ? 'Request Referral & Apply' : 'Apply Now'}
                          </>
                        )}
                      </Button>
                    )}

                    {job.applyUrl && (
                      <Button asChild variant="outline" size="sm">
                        <a href={job.applyUrl} target="_blank" rel="noreferrer">
                          Career Portal
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}

                    {canManage && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setInspectJob(job)}
                        >
                          <Users className="h-4 w-4" />
                          Applicants ({job.applicantCount})
                        </Button>
                        {isAdmin && job.status === JOB_STATUSES.PENDING_MODERATION && (
                          <Button
                            size="sm"
                            onClick={() =>
                              updateStatusMutation.mutate({
                                jobId: job.id,
                                status: JOB_STATUSES.ACTIVE,
                              })
                            }
                          >
                            Approve Listing
                          </Button>
                        )}
                        {job.status === JOB_STATUSES.ACTIVE && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() =>
                              updateStatusMutation.mutate({
                                jobId: job.id,
                                status: JOB_STATUSES.CLOSED,
                              })
                            }
                          >
                            Close
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Post Opportunity Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-xs">
          <Card className="max-h-[90vh] w-full max-w-lg overflow-y-auto shadow-xl">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border">
              <div>
                <CardTitle>Post Job or Internship</CardTitle>
                <CardDescription>Share a role or referral opportunity with your institution</CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="job-title">Role Title</Label>
                    <Input
                      id="job-title"
                      required
                      minLength={3}
                      placeholder="e.g. Software Engineer I / Summer Intern"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-company">Company</Label>
                    <Input
                      id="job-company"
                      required
                      minLength={2}
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-location">Location</Label>
                    <Input
                      id="job-location"
                      required
                      placeholder="Bengaluru / Remote"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-type">Employment Type</Label>
                    <select
                      id="job-type"
                      value={newJobType}
                      onChange={(e) => setNewJobType(e.target.value as JobType)}
                      className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                    >
                      <option value={JOB_TYPES.FULL_TIME}>Full-Time</option>
                      <option value={JOB_TYPES.INTERNSHIP}>Internship</option>
                      <option value={JOB_TYPES.PART_TIME}>Part-Time</option>
                      <option value={JOB_TYPES.CONTRACT}>Contract</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-mode">Work Mode</Label>
                    <select
                      id="job-mode"
                      value={newWorkMode}
                      onChange={(e) => setNewWorkMode(e.target.value as WorkMode)}
                      className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                    >
                      <option value={WORK_MODES.HYBRID}>Hybrid</option>
                      <option value={WORK_MODES.REMOTE}>Remote</option>
                      <option value={WORK_MODES.ONSITE}>On-Site</option>
                    </select>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="job-skills">Key Skills (comma-separated)</Label>
                    <Input
                      id="job-skills"
                      placeholder="TypeScript, React, Node.js, SQL"
                      value={skillsText}
                      onChange={(e) => setSkillsText(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="job-url">External Application Link (optional)</Label>
                    <Input
                      id="job-url"
                      type="url"
                      placeholder="https://careers.company.com/jobs/123"
                      value={applyUrl}
                      onChange={(e) => setApplyUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="job-desc">Role Description &amp; Requirements (min 20 chars)</Label>
                    <textarea
                      id="job-desc"
                      required
                      minLength={20}
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="flex w-full rounded-md border border-border bg-card px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={referralAvailable}
                    onChange={(e) => setReferralAvailable(e.target.checked)}
                    className="h-4 w-4 rounded border-border"
                  />
                  I can refer qualified candidates from our institution
                </label>

                {createError && (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {createError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createJobMutation.isPending}>
                    {createJobMutation.isPending ? 'Publishing...' : 'Publish Opportunity'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Apply / Request Referral Modal */}
      {applyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border">
              <div>
                <CardTitle className="text-lg">
                  {applyTarget.referralAvailable ? 'Request Referral' : 'Apply for Role'}
                </CardTitle>
                <CardDescription>
                  {applyTarget.title} at {applyTarget.company}
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setApplyTarget(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleApplySubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="apply-note">Why are you a strong fit? (min 10 chars)</Label>
                  <textarea
                    id="apply-note"
                    required
                    minLength={10}
                    rows={4}
                    placeholder="Highlight relevant projects, internships, or skills..."
                    value={applyNote}
                    onChange={(e) => setApplyNote(e.target.value)}
                    className="flex w-full rounded-md border border-border bg-card px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="resume-url">Resume / Portfolio URL (optional)</Label>
                  <Input
                    id="resume-url"
                    type="url"
                    placeholder="https://drive.google.com/..."
                    value={resumeUrl}
                    onChange={(e) => setResumeUrl(e.target.value)}
                  />
                </div>

                {applyError && (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {applyError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setApplyTarget(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={applyMutation.isPending}>
                    <Send className="h-4 w-4" />
                    {applyMutation.isPending ? 'Submitting...' : 'Submit'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* View Applicants Modal */}
      {inspectJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-xs">
          <Card className="max-h-[85vh] w-full max-w-lg overflow-y-auto shadow-xl">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border">
              <div>
                <CardTitle className="text-lg">Applicants &amp; Referral Requests</CardTitle>
                <CardDescription>
                  {inspectJob.title} &bull; {inspectJob.company}
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setInspectJob(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              {applicantsLoading ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Loading applicants...
                </p>
              ) : !applicants || applicants.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No applications submitted yet.
                </p>
              ) : (
                applicants.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-md border border-border bg-secondary/40 p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">
                        {app.applicant.fullName}
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(app.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      {app.applicant.email}
                      {app.applicant.department ? ` • ${app.applicant.department}` : ''}
                      {app.applicant.graduationYear
                        ? ` (Class of ${app.applicant.graduationYear})`
                        : ''}
                    </p>
                    <p className="pt-1 text-foreground">{app.note}</p>
                    {app.resumeUrl && (
                      <a
                        href={app.resumeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 pt-1 font-medium text-primary hover:underline"
                      >
                        View Resume / Portfolio
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </PageTransition>
  );
}