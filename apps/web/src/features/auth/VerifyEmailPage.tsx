import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest, setTenantSlug } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    const token = params.get('token');
    const tenant = params.get('tenant');
    if (tenant) setTenantSlug(tenant);

    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }

    apiRequest<{ membershipStatus: string; autoApproved: boolean }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
      skipAuthRefresh: true,
    })
      .then((res) => {
        setStatus('success');
        setMessage(
          res.autoApproved
            ? 'Your email is verified and your membership is active. You can now sign in.'
            : 'Your email is verified. Your account is now awaiting administrator approval.',
        );
      })
      .catch((err: unknown) => {
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Email verification failed.');
      });
  }, [params]);

  return (
    <PageTransition className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <Card>
        <CardHeader>
          <CardTitle>Email Verification</CardTitle>
          <CardDescription>
            {status === 'verifying' ? 'Validating token' : status === 'success' ? 'Confirmed' : 'Error'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-foreground">{message}</p>
          <Button asChild className="w-full">
            <Link to="/login">Go to Sign In</Link>
          </Button>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
