import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { USER_ROLES } from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { useTenant } from '@/app/providers/TenantProvider';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

export function RegisterPage() {
  const { register } = useAuth();
  const { tenant } = useTenant();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'ALUMNI' | 'STUDENT'>(USER_ROLES.ALUMNI);
  const [graduationYear, setGraduationYear] = useState('');
  const [department, setDepartment] = useState('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await register({
        firstName,
        lastName,
        email,
        password,
        role,
        graduationYear: graduationYear ? Number(graduationYear) : undefined,
        department: department || undefined,
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Join {tenant?.name ?? 'AlumniNet'}</CardTitle>
          <CardDescription>
            {tenant?.autoApproveMatchingDomains && tenant.allowedEmailDomains.length > 0
              ? `Emails ending in ${tenant.allowedEmailDomains.join(', ')} are auto-approved after verification.`
              : 'Your membership will be reviewed by an institution administrator.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {successMsg ? (
            <div className="space-y-4">
              <div className="rounded-md border border-border bg-secondary/50 p-4 text-sm text-foreground">
                {successMsg}
              </div>
              <Button asChild className="w-full">
                <Link to="/login">Return to Sign In</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="reg-email">Email</Label>
                <Input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="reg-password">Password (min 10 chars)</Label>
                <Input
                  id="reg-password"
                  type="password"
                  minLength={10}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="role">Member Role</Label>
                  <select
                    id="role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'ALUMNI' | 'STUDENT')}
                    className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                  >
                    <option value={USER_ROLES.ALUMNI}>Alumni</option>
                    <option value={USER_ROLES.STUDENT}>Student</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gradYear">Graduation Year</Label>
                  <Input
                    id="gradYear"
                    type="number"
                    min={1940}
                    max={2040}
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    placeholder="2022"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="department">Department / Major</Label>
                <Input
                  id="department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Computer Science"
                />
              </div>

              {error && (
                <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting || !tenant}>
                {submitting ? 'Creating account...' : 'Create Account'}
              </Button>
            </form>
          )}

          <p className="text-center text-sm text-muted-foreground">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
