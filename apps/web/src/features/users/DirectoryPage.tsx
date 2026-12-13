import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  ExternalLink,
  GraduationCap,
  Mail,
  MapPin,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { USER_ROLES, type ApiResponse, type MemberProfileDto } from '@alumninet/shared';
import { useTenant } from '@/app/providers/TenantProvider';
import { getAccessToken, getTenantSlug } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

interface DirectoryResponse {
  items: MemberProfileDto[];
  total: number;
  page: number;
  totalPages: number;
}

async function fetchDirectory(params: {
  q: string;
  role: string;
  company: string;
  department: string;
  graduationYear: string;
  mentorsOnly: boolean;
  page: number;
}): Promise<DirectoryResponse> {
  const searchParams = new URLSearchParams();
  searchParams.set('page', String(params.page));
  searchParams.set('limit', '12');
  if (params.q.trim()) searchParams.set('q', params.q.trim());
  if (params.role) searchParams.set('role', params.role);
  if (params.company.trim()) searchParams.set('company', params.company.trim());
  if (params.department.trim()) searchParams.set('department', params.department.trim());
  if (params.graduationYear.trim()) searchParams.set('graduationYear', params.graduationYear.trim());
  if (params.mentorsOnly) searchParams.set('mentorsOnly', 'true');

  const headers: Record<string, string> = {
    'X-Tenant-Slug': getTenantSlug(),
  };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/users?${searchParams.toString()}`, {
    headers,
    credentials: 'include',
  });
  const json = (await res.json()) as ApiResponse<MemberProfileDto[]>;
  if (!res.ok || !json.success) {
    throw new Error(!json.success ? json.error.message : 'Failed to load directory');
  }

  return {
    items: json.data,
    total: json.meta?.total ?? json.data.length,
    page: json.meta?.page ?? 1,
    totalPages: json.meta?.totalPages ?? 1,
  };
}

export function DirectoryPage() {
  const { tenant } = useTenant();

  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [department, setDepartment] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [mentorsOnly, setMentorsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedMember, setSelectedMember] = useState<MemberProfileDto | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: [
      'users',
      'directory',
      { q, role, company, department, graduationYear, mentorsOnly, page },
    ],
    queryFn: () =>
      fetchDirectory({ q, role, company, department, graduationYear, mentorsOnly, page }),
  });

  const resetFilters = () => {
    setQ('');
    setRole('');
    setCompany('');
    setDepartment('');
    setGraduationYear('');
    setMentorsOnly(false);
    setPage(1);
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {tenant?.name ?? 'Institution'} Directory
          </h1>
          <p className="text-sm text-muted-foreground">
            Discover verified alumni and students ({data?.total ?? 0} active members)
          </p>
        </div>

        {/* Role Filter Pills */}
        <div className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-card p-1">
          {[
            { label: 'All Members', value: '' },
            { label: 'Alumni', value: USER_ROLES.ALUMNI },
            { label: 'Students', value: USER_ROLES.STUDENT },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => {
                setRole(tab.value);
                setPage(1);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                role === tab.value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Filter Bar */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, headline, skill, or company..."
                className="pl-9"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Input
              placeholder="Filter by company..."
              value={company}
              onChange={(e) => {
                setCompany(e.target.value);
                setPage(1);
              }}
            />

            <Input
              placeholder="Department (e.g. Computer Science)"
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-36">
                <Input
                  type="number"
                  placeholder="Grad Year"
                  value={graduationYear}
                  onChange={(e) => {
                    setGraduationYear(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={mentorsOnly}
                  onChange={(e) => {
                    setMentorsOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-border"
                />
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Available Mentors Only
              </label>
            </div>

            {(q || role || company || department || graduationYear || mentorsOnly) && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Clear Filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results Grid */}
      {isLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Searching institution directory...
        </div>
      ) : error ? (
        <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          {error instanceof Error ? error.message : 'Unable to load directory'}
        </div>
      ) : data && data.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Users className="mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No matching members found</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try broadening your search filters or clearing the active filters.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data?.items.map((member) => (
              <Card
                key={member.id}
                className="flex flex-col justify-between transition-shadow hover:shadow-md"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                        {member.profile.firstName[0]}
                        {member.profile.lastName[0]}
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="truncate text-base">
                          {member.profile.fullName}
                        </CardTitle>
                        <CardDescription className="truncate text-xs">
                          {member.profile.headline ??
                            (member.profile.jobTitle && member.profile.company
                              ? `${member.profile.jobTitle} @ ${member.profile.company}`
                              : member.profile.department ?? member.role)}
                        </CardDescription>
                      </div>
                    </div>

                    <span className="shrink-0 rounded bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                      {member.role}
                    </span>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="space-y-1 text-xs text-muted-foreground">
                    {member.profile.company && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Briefcase className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {member.profile.jobTitle ? `${member.profile.jobTitle} at ` : ''}
                          {member.profile.company}
                        </span>
                      </div>
                    )}
                    {(member.profile.department || member.profile.graduationYear) && (
                      <div className="flex items-center gap-1.5 truncate">
                        <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {member.profile.department ?? ''}
                          {member.profile.graduationYear
                            ? ` • Class of ${member.profile.graduationYear}`
                            : ''}
                        </span>
                      </div>
                    )}
                    {member.profile.location?.city && (
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {member.profile.location.city}
                          {member.profile.location.country
                            ? `, ${member.profile.location.country}`
                            : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {member.mentorship.isMentor && member.mentorship.isAcceptingMentees && (
                    <div className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                      <Sparkles className="h-3 w-3" />
                      Open to Mentor
                    </div>
                  )}

                  {member.profile.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {member.profile.skills.slice(0, 4).map((skill) => (
                        <span
                          key={skill}
                          className="rounded border border-border bg-secondary/60 px-2 py-0.5 text-[11px] text-foreground"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setSelectedMember(member)}
                    >
                      View Full Profile
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">
                Page {data.page} of {data.totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Member Detail Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-xs">
          <Card className="max-h-[90vh] w-full max-w-lg overflow-y-auto shadow-xl">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-xl">{selectedMember.profile.fullName}</CardTitle>
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    {selectedMember.role}
                  </span>
                </div>
                <CardDescription className="mt-1">
                  {selectedMember.profile.headline ??
                    `${selectedMember.profile.department ?? ''} ${
                      selectedMember.profile.graduationYear
                        ? `• Class of ${selectedMember.profile.graduationYear}`
                        : ''
                    }`}
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
                aria-label="Close profile"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>

            <CardContent className="space-y-4 pt-4 text-sm">
              {selectedMember.profile.bio && (
                <p className="leading-relaxed text-foreground">{selectedMember.profile.bio}</p>
              )}

              <div className="space-y-1.5 rounded-md bg-secondary/50 p-3 text-xs">
                {selectedMember.profile.company && (
                  <div>
                    <span className="font-semibold">Role:</span>{' '}
                    {selectedMember.profile.jobTitle
                      ? `${selectedMember.profile.jobTitle} @ `
                      : ''}
                    {selectedMember.profile.company}
                  </div>
                )}
                {selectedMember.profile.department && (
                  <div>
                    <span className="font-semibold">Department:</span>{' '}
                    {selectedMember.profile.department}
                  </div>
                )}
                {selectedMember.profile.graduationYear && (
                  <div>
                    <span className="font-semibold">Batch:</span>{' '}
                    {selectedMember.profile.graduationYear}
                  </div>
                )}
                {selectedMember.email && (
                  <div className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-primary" />
                    <a href={`mailto:${selectedMember.email}`} className="text-primary hover:underline">
                      {selectedMember.email}
                    </a>
                  </div>
                )}
              </div>

              {selectedMember.mentorship.isMentor && (
                <div className="rounded-md border border-primary/20 bg-primary/5 p-3 space-y-1.5">
                  <p className="text-xs font-semibold text-primary">
                    Mentorship Status:{' '}
                    {selectedMember.mentorship.isAcceptingMentees
                      ? 'Accepting Mentees'
                      : 'Currently Full'}
                  </p>
                  {selectedMember.mentorship.mentorshipBio && (
                    <p className="text-xs text-muted-foreground">
                      {selectedMember.mentorship.mentorshipBio}
                    </p>
                  )}
                  {selectedMember.mentorship.topics.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {selectedMember.mentorship.topics.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-card px-2 py-0.5 text-[11px] font-medium text-foreground"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selectedMember.profile.skills.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMember.profile.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md border border-border bg-secondary px-2 py-0.5 text-xs"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                {selectedMember.profile.socialLinks?.linkedin && (
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={selectedMember.profile.socialLinks.linkedin}
                      target="_blank"
                      rel="noreferrer"
                    >
                      LinkedIn
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
                {selectedMember.profile.socialLinks?.github && (
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={selectedMember.profile.socialLinks.github}
                      target="_blank"
                      rel="noreferrer"
                    >
                      GitHub
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </PageTransition>
  );
}