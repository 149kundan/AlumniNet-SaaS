import { Navigate, Outlet } from 'react-router-dom';
import type { UserRole } from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';

export function RoleGuard({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { user } = useAuth();
  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to="/app" replace />;
  }
  return <Outlet />;
}
