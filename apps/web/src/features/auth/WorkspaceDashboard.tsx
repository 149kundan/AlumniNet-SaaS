import { LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useTenant } from '@/app/providers/TenantProvider';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';

export function WorkspaceDashboard() {
  const { tenant } = useTenant();
  const { user, logout } = useAuth();

  return (
    <PageTransition className="mx-auto max-w-5xl px-6 py-10 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-primary">
            {tenant?.name ?? 'AlumniNet'} ({tenant?.planCode})
          </p>
          <h1 className="text-2xl font-bold text-foreground">
            Welcome back, {user?.profile.fullName}
          </h1>
        </div>
        <Button variant="outline" size="sm" onClick={() => void logout()}>
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </header>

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
              <span className="text-muted-foreground">Status:</span> {user?.membershipStatus}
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
