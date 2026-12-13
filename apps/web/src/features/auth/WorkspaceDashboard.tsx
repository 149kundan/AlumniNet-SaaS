import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { USER_ROLES } from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { useTenant } from '@/app/providers/TenantProvider';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';

export function WorkspaceDashboard() {
  const { tenant } = useTenant();
  const { user } = useAuth();

  const roleActions = {
    [USER_ROLES.STUDENT]: [
      {
        title: 'Explore Alumni Directory',
        description: 'Filter verified graduates by company, graduation year, and department.',
        to: '/app/directory',
        icon: Users,
      },
      {
        title: 'Request Mentorship',
        description: 'Connect with alumni mentors for resume reviews and career guidance.',
        to: '/app/mentorship',
        icon: GraduationCap,
      },
      {
        title: 'Browse Internships & Jobs',
        description: 'Apply to opportunities shared by alumni recruiters.',
        to: '/app/jobs',
        icon: Briefcase,
      },
    ],
    [USER_ROLES.ALUMNI]: [
      {
        title: 'Become a Mentor',
        description: 'Set your mentorship topics and availability for current students.',
        to: '/app/mentorship',
        icon: GraduationCap,
      },
      {
        title: 'Post a Job or Referral',
        description: 'Share openings from your company with your alma mater.',
        to: '/app/jobs',
        icon: Briefcase,
      },
      {
        title: 'Connect with Batchmates',
        description: 'Find fellow alumni across industries and locations.',
        to: '/app/directory',
        icon: Users,
      },
    ],
    [USER_ROLES.INSTITUTION_ADMIN]: [
      {
        title: 'Verify Member Registrations',
        description: 'Approve or review pending student and alumni sign-ups.',
        to: '/app/admin',
        icon: UserCheck,
      },
      {
        title: 'Publish Campus Events',
        description: 'Create reunions, alumni talks, and career workshops.',
        to: '/app/events',
        icon: Calendar,
      },
      {
        title: 'Manage Institution Directory',
        description: 'View active members and institutional profile settings.',
        to: '/app/directory',
        icon: Users,
      },
    ],
    [USER_ROLES.SUPER_ADMIN]: [
      {
        title: 'Manage Institution Tenants',
        description: 'Provision colleges, assign SaaS plans, and monitor workspace status.',
        to: '/app/platform',
        icon: Building2,
      },
    ],
  };

  const quickActions = user ? roleActions[user.role] ?? [] : [];

  return (
    <PageTransition className="space-y-8">
      {/* Header Banner */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          {tenant?.name ?? 'AlumniNet'} &bull; {tenant?.planCode ?? 'SAAS'} Plan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Welcome back, {user?.profile.fullName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Signed in as <span className="font-medium text-foreground">{user?.role}</span>
          {user?.profile.department ? ` • ${user.profile.department}` : ''}
          {user?.profile.graduationYear ? ` (Class of ${user.profile.graduationYear})` : ''}
        </p>
      </div>

      {/* Role-Specific Quick Actions */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Recommended Actions for Your Role
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Card key={action.title} className="flex flex-col justify-between">
                <CardHeader>
                  <Icon className="mb-1 h-5 w-5 text-primary" />
                  <CardTitle className="text-base">{action.title}</CardTitle>
                  <CardDescription>{action.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild variant="outline" size="sm" className="w-full justify-between">
                    <Link to={action.to}>
                      Open
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Session & RBAC Verification Cards */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <UserCheck className="mb-1 h-5 w-5 text-primary" />
            <CardTitle>Authenticated Session</CardTitle>
            <CardDescription>Verified institution-scoped identity</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              <span className="text-muted-foreground">Email:</span> {user?.email}
            </div>
            <div>
              <span className="text-muted-foreground">Role:</span>{' '}
              <span className="font-semibold text-primary">{user?.role}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Membership Status:</span>{' '}
              {user?.membershipStatus}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <ShieldCheck className="mb-1 h-5 w-5 text-primary" />
            <CardTitle>Active RBAC Permissions</CardTitle>
            <CardDescription>Server-enforced capabilities for your role</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {user?.permissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded-md border border-border bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
                >
                  {perm}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}