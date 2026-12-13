import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Building2, Shield } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { useTenant } from '@/app/providers/TenantProvider';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, loginPlatformAdmin } = useAuth();
  const { tenant, tenantSlug, switchTenant, error: tenantError } = useTenant();

  const [mode, setMode] = useState<'INSTITUTION' | 'PLATFORM'>('INSTITUTION');
  const [slugInput, setSlugInput] = useState(tenantSlug);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'PLATFORM') {
        await loginPlatformAdmin(email, password);
        navigate(from ?? '/app/platform', { replace: true });
      } else {
        await login({email, password});
        navigate(from ?? '/app', { replace: true });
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
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-secondary p-1">
            <button
              type="button"
              onClick={() => {
                setMode('INSTITUTION');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'INSTITUTION'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Institution Member
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('PLATFORM');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'PLATFORM'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Platform Admin
            </button>
          </div>

          <div className="pt-1 text-xs font-medium uppercase tracking-wider text-primary">
            {mode === 'PLATFORM' ? 'AlumniNet SaaS Control Plane' : tenant?.name ?? 'AlumniNet'}
          </div>
          <CardTitle className="text-2xl">
            {mode === 'PLATFORM' ? 'Super Admin Sign In' : 'Sign in to your network'}
          </CardTitle>
          <CardDescription>
            {mode === 'PLATFORM'
              ? 'Manage provisioned university workspaces and subscription tiers.'
              : tenant?.branding.welcomeMessage ??
                'Connect with verified alumni, mentors, and opportunities.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {mode === 'INSTITUTION' && (
            <div className="rounded-md border border-border bg-secondary/50 p-3 space-y-2">
              <Label htmlFor="tenant-slug" className="text-xs text-muted-foreground">
                Institution Workspace Slug
              </Label>
              <div className="flex gap-2">
                <Input
                  id="tenant-slug"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="demo-university"
                  className="h-8 text-xs"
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
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">
                {mode === 'PLATFORM' ? 'Platform Admin Email' : 'Institutional Email'}
              </Label>
              <Input
                id="email"
                type="email"
                required
                placeholder={
                  mode === 'PLATFORM' ? 'superadmin@alumninet.app' : 'you@university.edu'
                }
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {mode === 'INSTITUTION' && (
                  <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                    Forgot password?
                  </Link>
                )}
              </div>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          {mode === 'INSTITUTION' && (
            <p className="text-center text-xs text-muted-foreground">
              New to {tenant?.name ?? 'this institution'}?{' '}
              <Link to="/register" className="font-medium text-primary hover:underline">
                Create an account
              </Link>
            </p>
          )}
        </CardContent>
      </Card>
    </PageTransition>
  );
}