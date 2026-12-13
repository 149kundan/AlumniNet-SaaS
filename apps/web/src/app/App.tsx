import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { USER_ROLES } from '@alumninet/shared';
import { AuthProvider } from './providers/AuthProvider';
import { TenantProvider } from './providers/TenantProvider';
import { ProtectedRoute } from './router/ProtectedRoute';
import { RoleGuard } from './router/RoleGuard';
import { ForgotPasswordPage, PendingApprovalPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage';
import { WorkspaceDashboard } from '@/features/auth/WorkspaceDashboard';
import { LandingPage } from '@/features/public/LandingPage';
import { AppLayout } from '@/shared/components/layout/AppLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function ModulePlaceholder({
  title,
  phase,
  description,
}: {
  title: string;
  phase: string;
  description: string;
}) {
  return (
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">{phase}</p>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        This module is scheduled next on our roadmap and will connect directly to the multi-tenant
        API.
      </CardContent>
    </Card>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TenantProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Authenticated Onboarding Status */}
              <Route element={<ProtectedRoute requireActive={false} />}>
                <Route path="/onboarding-status" element={<PendingApprovalPage />} />
              </Route>

              {/* Authenticated Active Workspace Shell */}
              <Route element={<ProtectedRoute requireActive />}>
                <Route path="/app" element={<AppLayout />}>
                  <Route index element={<WorkspaceDashboard />} />
                  <Route
                    path="directory"
                    element={
                      <ModulePlaceholder
                        title="Alumni Directory"
                        phase="Phase 2"
                        description="Search and filter verified alumni and students across your institution."
                      />
                    }
                  />
                  <Route
                    path="profile"
                    element={
                      <ModulePlaceholder
                        title="My Profile & Privacy Settings"
                        phase="Phase 2"
                        description="Manage your academic background, career details, skills, and visibility controls."
                      />
                    }
                  />
                  <Route
                    path="mentorship"
                    element={
                      <ModulePlaceholder
                        title="Mentorship Hub"
                        phase="Phase 4"
                        description="Discover alumni mentors, request guidance, and track active mentorships."
                      />
                    }
                  />
                  <Route
                    path="jobs"
                    element={
                      <ModulePlaceholder
                        title="Jobs & Internships Board"
                        phase="Phase 5"
                        description="Explore career opportunities and referrals posted by institution alumni."
                      />
                    }
                  />
                  <Route
                    path="events"
                    element={
                      <ModulePlaceholder
                        title="Campus & Alumni Events"
                        phase="Phase 5"
                        description="RSVP to upcoming reunions, webinars, and networking meetups."
                      />
                    }
                  />
                  <Route
                    path="messages"
                    element={
                      <ModulePlaceholder
                        title="Real-Time Messaging"
                        phase="Phase 6"
                        description="Direct messaging with privacy policy enforcement."
                      />
                    }
                  />

                  <Route element={<RoleGuard allowedRoles={[USER_ROLES.INSTITUTION_ADMIN]} />}>
                    <Route
                      path="admin"
                      element={
                        <ModulePlaceholder
                          title="Institution Admin Console"
                          phase="Phase 3"
                          description="Approve pending member registrations and customize institution settings."
                        />
                      }
                    />
                  </Route>

                  <Route element={<RoleGuard allowedRoles={[USER_ROLES.SUPER_ADMIN]} />}>
                    <Route
                      path="platform"
                      element={
                        <ModulePlaceholder
                          title="Super Admin SaaS Console"
                          phase="Phase 3"
                          description="Provision colleges, manage subscription tiers, and monitor platform health."
                        />
                      }
                    />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </TenantProvider>
    </QueryClientProvider>
  );
}