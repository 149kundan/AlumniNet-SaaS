import { Navigate, Outlet } from 'react-router-dom';
import { MEMBERSHIP_STATUSES } from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';

export function ProtectedRoute({ requireActive = true }: { requireActive?: boolean }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading workspace session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (requireActive && user.membershipStatus !== MEMBERSHIP_STATUSES.ACTIVE) {
    return <Navigate to="/onboarding-status" replace />;
  }

  return <Outlet />;
}
