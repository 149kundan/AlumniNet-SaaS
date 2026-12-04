
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { USER_ROLES } from '@alumninet/shared';
import type { AuthUserDto, UserRole } from '@alumninet/shared';
import { RoleGuard } from '../router/RoleGuard';

const mockUseAuth = vi.fn();

vi.mock('../providers/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUser: AuthUserDto = {
  id: 'user-1',
  tenantId: 'tenant-1',
  email: 'student@example.com',
  role: USER_ROLES.STUDENT,
  membershipStatus: 'ACTIVE',
  permissions: [],
  profile: {
    firstName: 'Test',
    lastName: 'Student',
    fullName: 'Test Student',
  },
};

function renderRoleGuard(allowedRoles: UserRole[]) {
  return render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route path="/app" element={<h1>App Dashboard</h1>} />

        <Route element={<RoleGuard allowedRoles={allowedRoles} />}>
          <Route
            path="/protected"
            element={<h1>Role Protected Content</h1>}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('RoleGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows a student to access a student-authorized route', () => {
    mockUseAuth.mockReturnValue({
      user: mockUser,
    });

    renderRoleGuard([USER_ROLES.STUDENT]);

    expect(
      screen.getByText('Role Protected Content'),
    ).toBeInTheDocument();
  });

  it('redirects a student from an admin-only route', () => {
    mockUseAuth.mockReturnValue({
      user: mockUser,
    });

    renderRoleGuard([USER_ROLES.INSTITUTION_ADMIN]);

    expect(screen.getByText('App Dashboard')).toBeInTheDocument();
  });

  it('allows an alumnus to access an alumni-authorized route', () => {
    mockUseAuth.mockReturnValue({
      user: {
        ...mockUser,
        role: USER_ROLES.ALUMNI,
      },
    });

    renderRoleGuard([USER_ROLES.ALUMNI]);

    expect(
      screen.getByText('Role Protected Content'),
    ).toBeInTheDocument();
  });

  it('redirects unauthenticated users to the app dashboard', () => {
    mockUseAuth.mockReturnValue({
      user: null,
    });

    renderRoleGuard([USER_ROLES.STUDENT]);

    expect(screen.getByText('App Dashboard')).toBeInTheDocument();
  });
});
