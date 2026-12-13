import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, Plus, ShieldAlert, Users } from 'lucide-react';
import {
  PLAN_CODES,
  type PlanCode,
  type PlatformOverviewDto,
} from '@alumninet/shared';
import { apiRequest } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

interface PlatformTenantRow {
  _id: string;
  name: string;
  slug: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_SETUP';
  allowedEmailDomains: string[];
  subscription?: {
    planCode: PlanCode;
    status: string;
  };
}

export function PlatformConsolePage() {
  const queryClient = useQueryClient();

  const { data: overview } = useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: () => apiRequest<PlatformOverviewDto>('/platform/overview'),
  });

  const { data: tenants, isLoading } = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: () => apiRequest<PlatformTenantRow[]>('/platform/tenants'),
  });

  // Provision new tenant form state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [domains, setDomains] = useState('');
  const [planCode, setPlanCode] = useState<PlanCode>(PLAN_CODES.GROWTH);
  const [adminFirstName, setAdminFirstName] = useState('');
  const [adminLastName, setAdminLastName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const createTenantMutation = useMutation({
    mutationFn: () =>
      apiRequest('/platform/tenants', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slug: slug.trim().toLowerCase(),
          allowedEmailDomains: domains
            .split(',')
            .map((d) => d.trim().toLowerCase())
            .filter(Boolean),
          planCode,
          initialAdmin: {
            firstName: adminFirstName,
            lastName: adminLastName,
            email: adminEmail,
            password: adminPassword,
          },
        }),
      }),
    onSuccess: async () => {
      setName('');
      setSlug('');
      setDomains('');
      setAdminFirstName('');
      setAdminLastName('');
      setAdminEmail('');
      setAdminPassword('');
      setCreateError(null);
      await queryClient.invalidateQueries({ queryKey: ['platform'] });
    },
    onError: (err: unknown) => {
      setCreateError(err instanceof Error ? err.message : 'Unable to provision institution');
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ tenantId, status }: { tenantId: string; status: 'ACTIVE' | 'SUSPENDED' }) =>
      apiRequest(`/platform/tenants/${tenantId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['platform'] }),
  });

  const updatePlanMutation = useMutation({
    mutationFn: ({ tenantId, newPlan }: { tenantId: string; newPlan: PlanCode }) =>
      apiRequest(`/platform/tenants/${tenantId}/subscription`, {
        method: 'PATCH',
        body: JSON.stringify({ planCode: newPlan }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['platform'] }),
  });

  const handleProvision = (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    createTenantMutation.mutate();
  };

  return (
    <PageTransition className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          SaaS Super Admin Console
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Platform Tenants &amp; Subscriptions</h1>
        <p className="text-sm text-muted-foreground">
          Provision university workspaces, assign subscription plans, and monitor platform health.
        </p>
      </div>

      {/* Platform Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-primary" />
              Total Institutions
            </CardDescription>
            <CardTitle className="text-3xl">{overview?.metrics.totalTenants ?? 0}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              Active Workspaces
            </CardDescription>
            <CardTitle className="text-3xl">{overview?.metrics.activeTenants ?? 0}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-destructive" />
              Suspended Workspaces
            </CardDescription>
            <CardTitle className="text-3xl">{overview?.metrics.suspendedTenants ?? 0}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-primary" />
              Total Network Members
            </CardDescription>
            <CardTitle className="text-3xl">{overview?.metrics.totalPlatformUsers ?? 0}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Provisioned Tenants Table */}
      <Card>
        <CardHeader>
          <CardTitle>Provisioned University Workspaces</CardTitle>
          <CardDescription>Manage SaaS tiers and workspace operational status.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-xs text-muted-foreground">Loading tenants...</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-secondary/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Institution</th>
                    <th className="px-4 py-2.5 font-medium">Allowed Domains</th>
                    <th className="px-4 py-2.5 font-medium">SaaS Plan</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tenants?.map((t) => (
                    <tr key={t._id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{t.name}</div>
                        <div className="font-mono text-muted-foreground">{t.slug}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {t.allowedEmailDomains.join(', ')}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Plan for ${t.name}`}
                          value={t.subscription?.planCode ?? PLAN_CODES.STARTER}
                          onChange={(e) =>
                            updatePlanMutation.mutate({
                              tenantId: t._id,
                              newPlan: e.target.value as PlanCode,
                            })
                          }
                          className="h-8 rounded border border-border bg-card px-2 text-xs font-medium"
                        >
                          <option value={PLAN_CODES.STARTER}>STARTER</option>
                          <option value={PLAN_CODES.GROWTH}>GROWTH</option>
                          <option value={PLAN_CODES.ENTERPRISE}>ENTERPRISE</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            t.status === 'ACTIVE'
                              ? 'bg-primary/10 text-primary'
                              : 'bg-destructive/10 text-destructive'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {t.status === 'ACTIVE' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs text-destructive"
                            onClick={() =>
                              toggleStatusMutation.mutate({
                                tenantId: t._id,
                                status: 'SUSPENDED',
                              })
                            }
                          >
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() =>
                              toggleStatusMutation.mutate({
                                tenantId: t._id,
                                status: 'ACTIVE',
                              })
                            }
                          >
                            Activate
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Provision New College Workspace */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Plus className="h-5 w-5" />
            <CardTitle>Provision New Institution Workspace</CardTitle>
          </div>
          <CardDescription>
            Creates an isolated tenant, assigns a subscription tier, and creates the initial
            Institution Admin account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProvision} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tenant-name">University / College Name</Label>
                <Input
                  id="tenant-name"
                  required
                  placeholder="Stanford Alumni Network"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tenant-slug">Workspace Slug</Label>
                <Input
                  id="tenant-slug"
                  required
                  placeholder="stanford-alumni"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tenant-domains">Official Email Domains</Label>
                <Input
                  id="tenant-domains"
                  required
                  placeholder="stanford.edu, alumni.stanford.edu"
                  value={domains}
                  onChange={(e) => setDomains(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tenant-plan">Initial Subscription Plan</Label>
                <select
                  id="tenant-plan"
                  value={planCode}
                  onChange={(e) => setPlanCode(e.target.value as PlanCode)}
                  className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                >
                  <option value={PLAN_CODES.STARTER}>STARTER (Up to 500 members)</option>
                  <option value={PLAN_CODES.GROWTH}>GROWTH (Up to 5,000 members)</option>
                  <option value={PLAN_CODES.ENTERPRISE}>ENTERPRISE (Up to 50,000 members)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-first">Initial Admin First Name</Label>
                <Input
                  id="admin-first"
                  required
                  value={adminFirstName}
                  onChange={(e) => setAdminFirstName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-last">Initial Admin Last Name</Label>
                <Input
                  id="admin-last"
                  required
                  value={adminLastName}
                  onChange={(e) => setAdminLastName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-email">Initial Admin Email</Label>
                <Input
                  id="admin-email"
                  type="email"
                  required
                  placeholder="admin@stanford.edu"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-pass">Initial Admin Password (min 10 chars)</Label>
                <Input
                  id="admin-pass"
                  type="password"
                  minLength={10}
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                />
              </div>
            </div>

            {createError && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {createError}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={createTenantMutation.isPending}>
                <Plus className="h-4 w-4" />
                {createTenantMutation.isPending ? 'Provisioning...' : 'Provision Workspace'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </PageTransition>
  );
}