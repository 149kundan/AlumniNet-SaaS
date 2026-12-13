import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  GraduationCap,
  Palette,
  Save,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  MEMBERSHIP_STATUSES,
  type AdminMemberItemDto,
  type ApiResponse,
  type InstitutionOverviewDto,
  type MembershipStatus,
  type UpdateTenantSettingsInput,
} from '@alumninet/shared';
import { useTenant } from '@/app/providers/TenantProvider';
import { apiRequest, getAccessToken, getTenantSlug } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

async function fetchAdminMembers(params: {
  status: string;
  q: string;
}): Promise<AdminMemberItemDto[]> {
  const searchParams = new URLSearchParams({ limit: '50' });
  if (params.status) searchParams.set('status', params.status);
  if (params.q.trim()) searchParams.set('q', params.q.trim());

  const headers: Record<string, string> = {
    'X-Tenant-Slug': getTenantSlug(),
  };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/admin/users?${searchParams.toString()}`, {
    headers,
    credentials: 'include',
  });
  const json = (await res.json()) as ApiResponse<AdminMemberItemDto[]>;
  if (!res.ok || !json.success) {
    throw new Error(!json.success ? json.error.message : 'Failed to load members');
  }
  return json.data;
}

export function InstitutionAdminPage() {
  const queryClient = useQueryClient();
  const { switchTenant, tenantSlug } = useTenant();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => apiRequest<InstitutionOverviewDto>('/admin/overview'),
  });

  const { data: members, isLoading: membersLoading } = useQuery({
    queryKey: ['admin', 'users', { statusFilter, searchQuery }],
    queryFn: () => fetchAdminMembers({ status: statusFilter, q: searchQuery }),
  });

  // Institution Settings State
  const [name, setName] = useState('');
  const [domainsText, setDomainsText] = useState('');
  const [autoApproveMatchingDomains, setAutoApproveMatchingDomains] = useState(true);
  const [primaryColor, setPrimaryColor] = useState('#1d4ed8');
  const [accentColor, setAccentColor] = useState('#f59e0b');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [moderateJobsBeforePublish, setModerateJobsBeforePublish] = useState(false);

  useEffect(() => {
    if (!overview) return;
    setName(overview.tenant.name);
    setDomainsText(overview.tenant.allowedEmailDomains.join(', '));
    setAutoApproveMatchingDomains(overview.tenant.autoApproveMatchingDomains);
    setPrimaryColor(overview.tenant.branding.primaryColor);
    setAccentColor(overview.tenant.branding.accentColor);
    setWelcomeMessage(overview.tenant.branding.welcomeMessage ?? '');
    setModerateJobsBeforePublish(overview.tenant.settings.moderateJobsBeforePublish);
  }, [overview]);

  const statusMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: MembershipStatus }) =>
      apiRequest<AdminMemberItemDto>(`/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      await queryClient.invalidateQueries({ queryKey: ['users', 'directory'] });
    },
  });

  const settingsMutation = useMutation({
    mutationFn: (payload: UpdateTenantSettingsInput) =>
      apiRequest('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      switchTenant(tenantSlug);
      setSettingsFeedback('Institution branding & settings updated.');
    },
  });

  const handleSettingsSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);
    const parsedDomains = domainsText
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);

    settingsMutation.mutate({
      name,
      allowedEmailDomains: parsedDomains,
      autoApproveMatchingDomains,
      branding: {
        primaryColor,
        accentColor,
        welcomeMessage,
      },
      settings: {
        moderateJobsBeforePublish,
      },
    });
  };

  if (overviewLoading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading institution admin console...
      </div>
    );
  }

  return (
    <PageTransition className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Institution Administration
        </p>
        <h1 className="text-2xl font-bold tracking-tight">{overview?.tenant.name} Console</h1>
        <p className="text-sm text-muted-foreground">
          Plan: <span className="font-semibold">{overview?.subscription.planCode}</span> (
          {overview?.metrics.totalMembers} / {overview?.subscription.maxActiveUsers} active seat
          limit)
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-primary" />
              Pending Approvals
            </CardDescription>
            <CardTitle className="text-3xl">
              {overview?.metrics.pendingApprovalCount ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <GraduationCap className="h-4 w-4 text-primary" />
              Verified Alumni
            </CardDescription>
            <CardTitle className="text-3xl">{overview?.metrics.activeAlumni ?? 0}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-primary" />
              Active Students
            </CardDescription>
            <CardTitle className="text-3xl">{overview?.metrics.activeStudents ?? 0}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              Opted-In Mentors
            </CardDescription>
            <CardTitle className="text-3xl">{overview?.metrics.activeMentorsCount ?? 0}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Member Verification & Moderation Table */}
      <Card>
        <CardHeader>
          <CardTitle>Member Registrations &amp; Access Control</CardTitle>
          <CardDescription>
            Review pending sign-ups or suspend/reactivate existing institution accounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'All', value: '' },
                { label: 'Pending Approval', value: MEMBERSHIP_STATUSES.PENDING_APPROVAL },
                { label: 'Active', value: MEMBERSHIP_STATUSES.ACTIVE },
                { label: 'Suspended', value: MEMBERSHIP_STATUSES.SUSPENDED },
              ].map((tab) => (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    statusFilter === tab.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search name or email..."
                className="h-9 pl-9 text-xs"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {membersLoading ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Loading members...</p>
          ) : !members || members.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No members match this filter.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-secondary/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Member</th>
                    <th className="px-4 py-2.5 font-medium">Role</th>
                    <th className="px-4 py-2.5 font-medium">Department / Batch</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{m.fullName}</div>
                        <div className="text-muted-foreground">{m.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-secondary px-2 py-0.5 font-medium">
                          {m.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {m.department ?? '—'}
                        {m.graduationYear ? ` (${m.graduationYear})` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            m.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE
                              ? 'bg-primary/10 text-primary'
                              : m.membershipStatus === MEMBERSHIP_STATUSES.PENDING_APPROVAL
                                ? 'bg-amber-500/15 text-amber-700'
                                : 'bg-destructive/10 text-destructive'
                          }`}
                        >
                          {m.membershipStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {m.membershipStatus === MEMBERSHIP_STATUSES.PENDING_APPROVAL && (
                            <>
                              <Button
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                disabled={statusMutation.isPending}
                                onClick={() =>
                                  statusMutation.mutate({
                                    userId: m.id,
                                    status: MEMBERSHIP_STATUSES.ACTIVE,
                                  })
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs text-destructive"
                                disabled={statusMutation.isPending}
                                onClick={() =>
                                  statusMutation.mutate({
                                    userId: m.id,
                                    status: MEMBERSHIP_STATUSES.REJECTED,
                                  })
                                }
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </>
                          )}

                          {m.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE &&
                            m.role !== 'INSTITUTION_ADMIN' && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs text-destructive"
                                disabled={statusMutation.isPending}
                                onClick={() =>
                                  statusMutation.mutate({
                                    userId: m.id,
                                    status: MEMBERSHIP_STATUSES.SUSPENDED,
                                  })
                                }
                              >
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Suspend
                              </Button>
                            )}

                          {(m.membershipStatus === MEMBERSHIP_STATUSES.SUSPENDED ||
                            m.membershipStatus === MEMBERSHIP_STATUSES.REJECTED) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({
                                  userId: m.id,
                                  status: MEMBERSHIP_STATUSES.ACTIVE,
                                })
                              }
                            >
                              Reactivate
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Institution Branding & Governance Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Palette className="h-5 w-5" />
            <CardTitle>Institution Branding &amp; Onboarding Policy</CardTitle>
          </div>
          <CardDescription>
            Customize your workspace appearance and domain auto-approval rules.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSettingsSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="inst-name">Institution Name</Label>
                <Input
                  id="inst-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inst-domains">Allowed Email Domains (comma-separated)</Label>
                <Input
                  id="inst-domains"
                  required
                  placeholder="demo.edu, alumni.demo.edu"
                  value={domainsText}
                  onChange={(e) => setDomainsText(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="primary-color">Primary Brand Color (Hex)</Label>
                <div className="flex gap-2">
                  <Input
                    id="primary-color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                  />
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded border border-border bg-card p-1"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="accent-color">Accent Color (Hex)</Label>
                <div className="flex gap-2">
                  <Input
                    id="accent-color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                  />
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded border border-border bg-card p-1"
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="welcome-msg">Login &amp; Landing Welcome Message</Label>
                <Input
                  id="welcome-msg"
                  value={welcomeMessage}
                  onChange={(e) => setWelcomeMessage(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoApproveMatchingDomains}
                  onChange={(e) => setAutoApproveMatchingDomains(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
                Automatically approve members who verify an official institution email domain
              </label>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={moderateJobsBeforePublish}
                  onChange={(e) => setModerateJobsBeforePublish(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
                Require admin moderation before alumni job postings go live
              </label>
            </div>

            {settingsFeedback && (
              <div className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary">
                {settingsFeedback}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={settingsMutation.isPending}>
                <Save className="h-4 w-4" />
                {settingsMutation.isPending ? 'Saving...' : 'Save Institution Settings'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </PageTransition>
  );
}