import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Lock, Mail } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useTenant } from '@/app/providers/TenantProvider';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { tenant, tenantSlug, switchTenant, error: tenantError } = useTenant();

  const [slugInput, setSlugInput] = useState(tenantSlug);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ email, password });
      if (user.membershipStatus === 'ACTIVE') {
        navigate('/app', { replace: true });
      } else {
        navigate('/onboarding-status', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
              <Building2 className="h-4 w-4" />
              {tenant ? tenant.name : 'Select Institution'}
            </span>
          </div>
          <CardTitle className="text-2xl">Sign in to AlumniNet</CardTitle>
          <CardDescription>
            {tenant?.branding.welcomeMessage ?? 'Connect with verified alumni and students from your institution.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-md border border-border bg-secondary/40 p-3 space-y-2">
            <Label htmlFor="tenant-slug" className="text-xs text-muted-foreground">
              Institution Workspace Slug
            </Label>
            <div className="flex gap-2">
              <Input
                id="tenant-slug"
                value={slugInput}
                onChange={(e) => setSlugInput(e.target.value)}
                placeholder="demo-university"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => switchTenant(slugInput)}
              >
                Switch
              </Button>
            </div>
            {tenantError && <p className="text-xs text-destructive">{tenantError}</p>}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  required
                  className="pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  required
                  className="pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting || !tenant}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            New to {tenant?.name ?? 'this institution'}?{' '}
            <Link to="/register" className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
