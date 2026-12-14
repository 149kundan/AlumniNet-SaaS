import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  GraduationCap,
  MessageSquarePlus,
  Search,
  Send,
  Sparkles,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  MENTORSHIP_STATUSES,
  USER_ROLES,
  type ApiResponse,
  type MemberProfileDto,
  type MentorshipRequestDto,
  type MentorshipStatus,
} from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { apiRequest, getAccessToken, getTenantSlug } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

async function fetchMentors(params: { q: string; topic: string }): Promise<MemberProfileDto[]> {
  const searchParams = new URLSearchParams({ limit: '30' });
  if (params.q.trim()) searchParams.set('q', params.q.trim());
  if (params.topic.trim()) searchParams.set('topic', params.topic.trim());

  const headers: Record<string, string> = {
    'X-Tenant-Slug': getTenantSlug(),
  };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/mentorship/mentors?${searchParams.toString()}`, {
    headers,
    credentials: 'include',
  });
  const json = (await res.json()) as ApiResponse<MemberProfileDto[]>;
  if (!res.ok || !json.success) {
    throw new Error(!json.success ? json.error.message : 'Failed to load mentors');
  }
  return json.data;
}

export function MentorshipPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const isAlumni = user?.role === USER_ROLES.ALUMNI;
  const isStudent = user?.role === USER_ROLES.STUDENT;

  const [activeTab, setActiveTab] = useState<'DISCOVER' | 'REQUESTS'>(
    isAlumni ? 'REQUESTS' : 'DISCOVER',
  );
  const [q, setQ] = useState('');
  const [topicFilter, setTopicFilter] = useState('');

  // Request Modal state (for Students)
  const [targetMentor, setTargetMentor] = useState<MemberProfileDto | null>(null);
  const [reqTopic, setReqTopic] = useState('');
  const [reqGoals, setReqGoals] = useState('');
  const [reqMessage, setReqMessage] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  // Mentor response notes keyed by requestId
  const [responseNotes, setResponseNotes] = useState<Record<string, string>>({});

  const { data: mentors, isLoading: mentorsLoading } = useQuery({
    queryKey: ['mentorship', 'mentors', { q, topicFilter }],
    queryFn: () => fetchMentors({ q, topic: topicFilter }),
  });

  const { data: requests, isLoading: requestsLoading } = useQuery({
    queryKey: ['mentorship', 'requests'],
    queryFn: () => apiRequest<MentorshipRequestDto[]>('/mentorship/requests'),
  });

  const createRequestMutation = useMutation({
    mutationFn: () =>
      apiRequest<MentorshipRequestDto>('/mentorship/requests', {
        method: 'POST',
        body: JSON.stringify({
          mentorId: targetMentor!.id,
          topic: reqTopic,
          goals: reqGoals,
          ...(reqMessage.trim() ? { message: reqMessage.trim() } : {}),
        }),
      }),
    onSuccess: async () => {
      setTargetMentor(null);
      setReqTopic('');
      setReqGoals('');
      setReqMessage('');
      setModalError(null);
      setActiveTab('REQUESTS');
      await queryClient.invalidateQueries({ queryKey: ['mentorship'] });
    },
    onError: (err: unknown) => {
      setModalError(err instanceof Error ? err.message : 'Unable to send mentorship request');
    },
  });

  const respondMutation = useMutation({
    mutationFn: ({
      requestId,
      status,
      mentorResponseNote,
    }: {
      requestId: string;
      status: MentorshipStatus;
      mentorResponseNote?: string;
    }) =>
      apiRequest<MentorshipRequestDto>(`/mentorship/requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(mentorResponseNote?.trim() ? { mentorResponseNote: mentorResponseNote.trim() } : {}),
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mentorship'] });
    },
  });

  const handleOpenModal = (mentor: MemberProfileDto) => {
    setTargetMentor(mentor);
    setReqTopic(mentor.mentorship.topics[0] ?? 'Career Guidance');
    setReqGoals('');
    setReqMessage('');
    setModalError(null);
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    createRequestMutation.mutate();
  };

  const pendingCount =
    requests?.filter((r) => r.status === MENTORSHIP_STATUSES.PENDING).length ?? 0;

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">1:1 Mentorship Hub</h1>
          <p className="text-sm text-muted-foreground">
            {isAlumni
              ? 'Manage incoming student mentorship requests and track active mentoring sessions.'
              : 'Connect with verified alumni mentors for career advice, resume reviews, and guidance.'}
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1.5 rounded-lg border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setActiveTab('DISCOVER')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'DISCOVER'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            Browse Mentors ({mentors?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('REQUESTS')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'REQUESTS'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            My Engagements
            {pendingCount > 0 && (
              <span className="rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'DISCOVER' ? (
        <div className="space-y-6">
          {/* Search & Topic Filter */}
          <Card>
            <CardContent className="grid gap-3 pt-6 sm:grid-cols-2">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search mentors by name, company, or skill..."
                  className="pl-9"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <Input
                placeholder="Filter by mentorship topic (e.g. System Design)..."
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
              />
            </CardContent>
          </Card>

          {mentorsLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading available mentors...
            </div>
          ) : !mentors || mentors.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Users className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">No alumni mentors found</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Alumni can opt into mentoring anytime from their My Profile page.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {mentors.map((mentor) => {
                const slotsLeft = Math.max(
                  0,
                  mentor.mentorship.maxMentees - mentor.mentorship.activeMenteeCount,
                );
                const canRequest =
                  isStudent && mentor.mentorship.isAcceptingMentees && slotsLeft > 0;

                return (
                  <Card key={mentor.id} className="flex flex-col justify-between">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base">{mentor.profile.fullName}</CardTitle>
                          <CardDescription className="text-xs">
                            {mentor.profile.headline ??
                              (mentor.profile.jobTitle && mentor.profile.company
                                ? `${mentor.profile.jobTitle} @ ${mentor.profile.company}`
                                : 'Alumni Mentor')}
                          </CardDescription>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            mentor.mentorship.isAcceptingMentees && slotsLeft > 0
                              ? 'bg-primary/10 text-primary'
                              : 'bg-secondary text-muted-foreground'
                          }`}
                        >
                          {mentor.mentorship.isAcceptingMentees && slotsLeft > 0
                            ? `${slotsLeft} slot${slotsLeft === 1 ? '' : 's'} open`
                            : 'Full'}
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <div className="space-y-1 text-xs text-muted-foreground">
                        {mentor.profile.company && (
                          <div className="flex items-center gap-1.5">
                            <Briefcase className="h-3.5 w-3.5 shrink-0" />
                            <span>{mentor.profile.company}</span>
                          </div>
                        )}
                        {(mentor.profile.department || mentor.profile.graduationYear) && (
                          <div className="flex items-center gap-1.5">
                            <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {mentor.profile.department ?? ''}
                              {mentor.profile.graduationYear
                                ? ` • Class of ${mentor.profile.graduationYear}`
                                : ''}
                            </span>
                          </div>
                        )}
                      </div>

                      {mentor.mentorship.mentorshipBio && (
                        <p className="line-clamp-2 text-xs text-foreground">
                          {mentor.mentorship.mentorshipBio}
                        </p>
                      )}

                      {mentor.mentorship.topics.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {mentor.mentorship.topics.map((topic) => (
                            <span
                              key={topic}
                              className="inline-flex items-center gap-1 rounded border border-border bg-secondary/60 px-2 py-0.5 text-[11px]"
                            >
                              <Sparkles className="h-2.5 w-2.5 text-primary" />
                              {topic}
                            </span>
                          ))}
                        </div>
                      )}

                      {isStudent && (
                        <div className="pt-2">
                          <Button
                            size="sm"
                            className="w-full"
                            disabled={!canRequest}
                            onClick={() => handleOpenModal(mentor)}
                          >
                            <MessageSquarePlus className="h-4 w-4" />
                            {canRequest ? 'Request Mentorship' : 'Unavailable'}
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* My Engagements (Incoming & Outgoing Requests) */
        <div className="space-y-4">
          {requestsLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading mentorship requests...
            </div>
          ) : !requests || requests.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Clock className="mb-2 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">No mentorship requests yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isAlumni
                    ? 'Make sure "List me as an Alumni Mentor" is enabled in My Profile to receive requests.'
                    : 'Switch to "Browse Mentors" to send your first mentorship request.'}
                </p>
              </CardContent>
            </Card>
          ) : (
            requests.map((req) => {
              const amIMentor = req.mentor.id === user?.id;
              const counterpart = amIMentor ? req.mentee : req.mentor;

              return (
                <Card key={req.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-base">{req.topic}</CardTitle>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              req.status === MENTORSHIP_STATUSES.ACCEPTED
                                ? 'bg-primary/10 text-primary'
                                : req.status === MENTORSHIP_STATUSES.PENDING
                                  ? 'bg-amber-500/15 text-amber-700'
                                  : req.status === MENTORSHIP_STATUSES.COMPLETED
                                    ? 'bg-secondary text-foreground'
                                    : 'bg-destructive/10 text-destructive'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                        <CardDescription className="mt-1 text-xs">
                          {amIMentor ? 'Mentee: ' : 'Mentor: '}
                          <span className="font-semibold text-foreground">
                            {counterpart.fullName}
                          </span>
                          {counterpart.company ? ` (${counterpart.company})` : ''}
                          {counterpart.department ? ` • ${counterpart.department}` : ''}
                        </CardDescription>
                      </div>

                      <span className="text-xs text-muted-foreground">
                        {new Date(req.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 text-sm">
                    <div className="rounded-md bg-secondary/50 p-3 space-y-1.5 text-xs">
                      <div>
                        <span className="font-semibold">Mentorship Goals:</span> {req.goals}
                      </div>
                      {req.message && (
                        <div>
                          <span className="font-semibold">Intro Note:</span> {req.message}
                        </div>
                      )}
                      {req.mentorResponseNote && (
                        <div className="border-t border-border pt-1.5 text-primary">
                          <span className="font-semibold">Mentor Note:</span>{' '}
                          {req.mentorResponseNote}
                        </div>
                      )}
                    </div>

                    {/* Mentor Actions on PENDING */}
                    {amIMentor && req.status === MENTORSHIP_STATUSES.PENDING && (
                      <div className="space-y-2 pt-1">
                        <Input
                          placeholder="Optional note to student (e.g. calendar link or next steps)..."
                          className="h-8 text-xs"
                          value={responseNotes[req.id] ?? ''}
                          onChange={(e) =>
                            setResponseNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            disabled={respondMutation.isPending}
                            onClick={() =>
                              respondMutation.mutate({
                                requestId: req.id,
                                status: MENTORSHIP_STATUSES.ACCEPTED,
                                mentorResponseNote: responseNotes[req.id],
                              })
                            }
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Accept Mentee
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive"
                            disabled={respondMutation.isPending}
                            onClick={() =>
                              respondMutation.mutate({
                                requestId: req.id,
                                status: MENTORSHIP_STATUSES.DECLINED,
                                mentorResponseNote: responseNotes[req.id],
                              })
                            }
                          >
                            <XCircle className="h-4 w-4" />
                            Decline
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Student Action on PENDING */}
                    {!amIMentor && req.status === MENTORSHIP_STATUSES.PENDING && (
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={respondMutation.isPending}
                          onClick={() =>
                            respondMutation.mutate({
                              requestId: req.id,
                              status: MENTORSHIP_STATUSES.CANCELLED,
                            })
                          }
                        >
                          Cancel Request
                        </Button>
                      </div>
                    )}

                    {/* Either Party Can Complete an ACCEPTED Mentorship */}
                    {req.status === MENTORSHIP_STATUSES.ACCEPTED && (
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={respondMutation.isPending}
                          onClick={() =>
                            respondMutation.mutate({
                              requestId: req.id,
                              status: MENTORSHIP_STATUSES.COMPLETED,
                            })
                          }
                        >
                          <CheckCircle2 className="h-4 w-4 text-primary" />
                          Mark Mentorship Completed
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Request Mentorship Modal */}
      {targetMentor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border">
              <div>
                <CardTitle className="text-lg">Request Mentorship</CardTitle>
                <CardDescription>
                  Send a structured request to {targetMentor.profile.fullName}
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setTargetMentor(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>

            <CardContent className="pt-4">
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="req-topic">Focus Topic</Label>
                  <Input
                    id="req-topic"
                    required
                    minLength={2}
                    maxLength={80}
                    value={reqTopic}
                    onChange={(e) => setReqTopic(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="req-goals">What are your specific goals? (min 10 chars)</Label>
                  <textarea
                    id="req-goals"
                    required
                    minLength={10}
                    maxLength={1000}
                    rows={3}
                    placeholder="e.g. Looking for feedback on my backend systems project and advice on preparing for software engineering interviews."
                    value={reqGoals}
                    onChange={(e) => setReqGoals(e.target.value)}
                    className="flex w-full rounded-md border border-border bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="req-message">Optional Introduction Note</Label>
                  <Input
                    id="req-message"
                    placeholder="Share a quick intro about your batch/interests..."
                    value={reqMessage}
                    onChange={(e) => setReqMessage(e.target.value)}
                  />
                </div>

                {modalError && (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {modalError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTargetMentor(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createRequestMutation.isPending}>
                    <Send className="h-4 w-4" />
                    {createRequestMutation.isPending ? 'Sending...' : 'Send Request'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </PageTransition>
  );
}