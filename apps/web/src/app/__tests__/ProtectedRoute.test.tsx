import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { MEMBERSHIP_STATUSES, USER_ROLES } from '@alumninet/shared';
import type { AuthUserDto } from '@alumninet/shared';
import { ProtectedRoute } from '../router/ProtectedRoute';

// Mock the authentication provider
const mockUseAuth = vi.fn();

vi.mock('../providers/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUser: AuthUserDto = {
  id: 'user-1',
  tenantId: 'tenant-1',
  email: 'student@example.com',
  role: USER_ROLES.STUDENT,
  membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
  permissions: [],
  profile: {
    firstName: 'Test',
    lastName: 'Student',
    fullName: 'Test Student',
  },
};

function renderProtectedRoute(requireActive = true) {
  return render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route path="/login" element={<h1>Login Page</h1>} />
        <Route
          path="/onboarding-status"
          element={<h1>Onboarding Status Page</h1>}
        />

        <Route element={<ProtectedRoute requireActive={requireActive} />}>
          <Route
            path="/protected"
            element={<h1>Protected Content</h1>}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading message while authentication is loading', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: true,
    });

    renderProtectedRoute();

    expect(
      screen.getByText('Loading workspace session...'),
    ).toBeInTheDocument();
  });

  it('redirects unauthenticated users to login', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
    });

    renderProtectedRoute();

    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('redirects users with inactive membership to onboarding status', () => {
    mockUseAuth.mockReturnValue({
      user: {
        ...mockUser,
        membershipStatus: MEMBERSHIP_STATUSES.PENDING_APPROVAL,
      },
      isLoading: false,
    });

    renderProtectedRoute();

    expect(
      screen.getByText('Onboarding Status Page'),
    ).toBeInTheDocument();
  });

  it('allows active members to access protected content', () => {
    mockUseAuth.mockReturnValue({
      user: mockUser,
      isLoading: false,
    });

    renderProtectedRoute();

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });

  it('allows inactive members when requireActive is false', () => {
    mockUseAuth.mockReturnValue({
      user: {
        ...mockUser,
        membershipStatus: MEMBERSHIP_STATUSES.PENDING_APPROVAL,
      },
      isLoading: false,
    });

    renderProtectedRoute(false);

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });
});