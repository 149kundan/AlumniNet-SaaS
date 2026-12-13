import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  GraduationCap,
  MessageSquare,
  Shield,
  Users,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useTenant } from '@/app/providers/TenantProvider';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';

const DEMO_WORKSPACES = [
  { slug: 'demo-university', label: 'Demo University', domain: 'demo.edu' },
  { slug: 'pacific-tech', label: 'Pacific Institute of Technology', domain: 'pacific.edu' },
];

export function LandingPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tenant, tenantSlug, switchTenant, error: tenantError } = useTenant();
  const [slugInput, setSlugInput] = useState(tenantSlug);

  const handleWorkspaceSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!slugInput.trim()) return;
    switchTenant(slugInput);
  };

  return (
    <PageTransition className="min-h-screen bg-background text-foreground">
      {/* Top Public Navbar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">AlumniNet</span>
              <span className="ml-2 hidden rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:inline-block">
                SaaS
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            {user ? (
              <Button asChild size="sm">
                <Link to="/app">
                  Open Workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">Sign In</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register">Join Network</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-primary shadow-xs">
              <Shield className="h-3.5 w-3.5" />
              Multi-Tenant Institutional Alumni &amp; Career Cloud
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
              Turn your college alumni into an active career &amp; mentorship network.
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              One isolated, branded workspace for every university. Students discover verified
              alumni mentors, alumni post jobs and internships, and administrators manage their
              entire community from a single dashboard.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button size="lg" onClick={() => navigate(user ? '/app' : '/register')}>
                {user ? 'Go to Dashboard' : 'Create Member Account'}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" onClick={() => navigate('/login')}>
                Sign In to Your Institution
              </Button>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Strict tenant data isolation
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Domain-verified onboarding
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Role-based access control
              </span>
            </div>
          </div>

          {/* Interactive Institution Workspace Selector Card */}
          <div className="lg:col-span-5">
            <Card className="border-border shadow-md">
              <CardHeader>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                  <Building2 className="h-4 w-4" />
                  Institution Workspace Finder
                </div>
                <CardTitle className="text-xl">Select Your University</CardTitle>
                <CardDescription>
                  Switch between institution workspaces to preview live branding and sign in.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleWorkspaceSubmit} className="flex gap-2">
                  <Input
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="e.g. demo-university"
                    aria-label="Institution slug"
                  />
                  <Button type="submit" variant="secondary">
                    Load
                  </Button>
                </form>

                {tenantError ? (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {tenantError}
                  </div>
                ) : tenant ? (
                  <div className="rounded-lg border border-border bg-secondary/40 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{tenant.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Slug: <code className="font-mono">{tenant.slug}</code> &bull; Plan:{' '}
                          {tenant.planCode}
                        </p>
                      </div>
                      <span
                        className="h-4 w-4 rounded-full border border-border"
                        style={{ backgroundColor: tenant.branding.primaryColor }}
                        title="Institution Primary Brand Color"
                      />
                    </div>
                    {tenant.branding.welcomeMessage && (
                      <p className="text-xs text-muted-foreground">
                        {tenant.branding.welcomeMessage}
                      </p>
                    )}
                    <div className="flex gap-2 pt-1">
                      <Button asChild size="sm" className="flex-1">
                        <Link to="/login">Sign In</Link>
                      </Button>
                      <Button asChild size="sm" variant="outline" className="flex-1">
                        <Link to="/register">Register</Link>
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Quick-switch seeded demo workspaces:
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {DEMO_WORKSPACES.map((ws) => (
                      <button
                        key={ws.slug}
                        type="button"
                        onClick={() => {
                          setSlugInput(ws.slug);
                          switchTenant(ws.slug);
                        }}
                        className={`rounded-md border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          tenantSlug === ws.slug
                            ? 'border-primary bg-primary/5 font-medium text-primary'
                            : 'border-border bg-card text-foreground hover:bg-secondary'
                        }`}
                      >
                        <div className="truncate font-semibold">{ws.label}</div>
                        <div className="text-[11px] text-muted-foreground">@{ws.domain}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Core Platform Pillars */}
      <section className="border-t border-border bg-card py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight">
              Built for every stakeholder on campus
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Four role-tailored experiences backed by a single multi-tenant architecture.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader>
                <Users className="mb-1 h-5 w-5 text-primary" />
                <CardTitle className="text-base">Alumni Directory</CardTitle>
                <CardDescription>
                  Search graduates by company, graduation batch, department, and technical skills.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <GraduationCap className="mb-1 h-5 w-5 text-primary" />
                <CardTitle className="text-base">1:1 Mentorship</CardTitle>
                <CardDescription>
                  Structured mentorship matching between experienced alumni and current students.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <Briefcase className="mb-1 h-5 w-5 text-primary" />
                <CardTitle className="text-base">Jobs &amp; Referrals</CardTitle>
                <CardDescription>
                  Exclusive job and internship openings shared directly by verified alumni recruiters.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-1 flex items-center gap-2 text-primary">
                  <Calendar className="h-5 w-5" />
                  <MessageSquare className="h-4 w-4" />
                </div>
                <CardTitle className="text-base">Events &amp; Messaging</CardTitle>
                <CardDescription>
                  Reunions, webinars, and privacy-respecting real-time networking conversations.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </section>
    </PageTransition>
  );
}