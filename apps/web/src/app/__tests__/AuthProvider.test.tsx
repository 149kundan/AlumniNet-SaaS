
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '../providers/AuthProvider';
import { apiRequest, setAccessToken } from '@/shared/api/httpClient';
import { useTenant } from '../providers/TenantProvider';

vi.mock('@/shared/api/httpClient', () => ({
    apiRequest: vi.fn(),
    setAccessToken: vi.fn(),
}));

vi.mock('../providers/TenantProvider', () => ({
    useTenant: vi.fn(),
}));

const mockApiRequest = vi.mocked(apiRequest);
const mockSetAccessToken = vi.mocked(setAccessToken);
const mockUseTenant = vi.mocked(useTenant);

import { MEMBERSHIP_STATUSES, USER_ROLES } from '@alumninet/shared';
import type { AuthUserDto } from '@alumninet/shared';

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


function AuthConsumer() {
    const {
        user,
        isLoading,
        login,
        register,
        logout,
    } = useAuth();

    return (
        <div>
            <p>{isLoading ? 'Loading' : 'Loaded'}</p>
            <p>{user ? user.email : 'No user'}</p>

            <button
                onClick={() =>
                    void login({
                        email: 'student@example.com',
                        password: 'Password123!',
                    })
                }
            >
                Login
            </button>

            <button
                onClick={() =>
                    void register({
                        email: 'new@example.com',
                        password: 'Password123!',
                        role: USER_ROLES.STUDENT,
                        firstName: 'New',
                        lastName: 'Student',
                    })
                }
            >
                Register
            </button>

            <button onClick={() => void logout().catch(() => { })}>
                Logout
            </button>
        </div>
    );
}
function renderAuthProvider() {
    return render(
        <AuthProvider>
            <AuthConsumer />
        </AuthProvider>,
    );
}
describe('AuthProvider', () => {
    beforeEach(() => {
        vi.clearAllMocks();

        mockUseTenant.mockReturnValue({
            tenant: null,
            tenantSlug: 'demo-university',
            isLoading: false,
            error: null,
            switchTenant: vi.fn(),
        });
    });
    it('restores an existing session when the provider mounts', async () => {
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'test-access-token',
            user: mockUser,
        } as never);

        renderAuthProvider();

        await waitFor(() => {
            expect(screen.getByText('Loaded')).toBeInTheDocument();
        });

        expect(screen.getByText('student@example.com')).toBeInTheDocument();

        expect(mockSetAccessToken).toHaveBeenCalledWith('test-access-token');

        expect(mockApiRequest).toHaveBeenCalledWith('/auth/refresh', {
            method: 'POST',
            skipAuthRefresh: true,
        });
    });
    it('clears authentication when session restoration fails', async () => {
        mockApiRequest.mockRejectedValueOnce(new Error('Session expired'));

        renderAuthProvider();

        await waitFor(() => {
            expect(screen.getByText('Loaded')).toBeInTheDocument();
        });

        expect(screen.getByText('No user')).toBeInTheDocument();

        expect(mockSetAccessToken).toHaveBeenCalledWith(null);
    });

    it('logs in a user successfully', async () => {
        // First response: automatic session refresh
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'refresh-access-token',
            user: mockUser,
        } as never);

        // Second response: actual login request
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'login-access-token',
            user: mockUser,
        } as never);

        renderAuthProvider();

        await waitFor(() => {
            expect(screen.getByText('Loaded')).toBeInTheDocument();
        });

        const user = userEvent.setup();

        await user.click(screen.getByRole('button', { name: 'Login' }));

        await waitFor(() => {
            expect(mockSetAccessToken).toHaveBeenCalledWith('login-access-token');
        });

        expect(screen.getByText('student@example.com')).toBeInTheDocument();

        expect(mockApiRequest).toHaveBeenCalledWith('/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                email: 'student@example.com',
                password: 'Password123!',
            }),
            skipAuthRefresh: true,
        });
    });
    it('registers a new user successfully', async () => {
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'refresh-access-token',
            user: mockUser,
        } as never);

        mockApiRequest.mockResolvedValueOnce({
            message: 'Registration successful',
        } as never);

        renderAuthProvider();

        await waitFor(() => {
            expect(screen.getByText('Loaded')).toBeInTheDocument();
        });

        const user = userEvent.setup();

        await user.click(screen.getByRole('button', { name: 'Register' }));

        await waitFor(() => {
            expect(mockApiRequest).toHaveBeenCalledWith('/auth/register', {
                method: 'POST',
                body: JSON.stringify({
                    email: 'new@example.com',
                    password: 'Password123!',
                    role: USER_ROLES.STUDENT,
                    firstName: 'New',
                    lastName: 'Student',
                }),
                skipAuthRefresh: true,
            });
        });

        expect(mockSetAccessToken).toHaveBeenCalledTimes(1);
        expect(screen.getByText('student@example.com')).toBeInTheDocument();
    });
    it('logs out a user successfully', async () => {
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'refresh-access-token',
            user: mockUser,
        } as never);

        mockApiRequest.mockResolvedValueOnce({} as never);

        renderAuthProvider();

        await waitFor(() => {
            expect(screen.getByText('student@example.com')).toBeInTheDocument();
        });

        const user = userEvent.setup();

        await user.click(screen.getByRole('button', { name: 'Logout' }));

        await waitFor(() => {
            expect(screen.getByText('No user')).toBeInTheDocument();
        });

        expect(mockSetAccessToken).toHaveBeenLastCalledWith(null);

        expect(mockApiRequest).toHaveBeenCalledWith('/auth/logout', {
            method: 'POST',
            skipAuthRefresh: true,
        });
    });
    it('clears authentication even when logout request fails', async () => {
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'refresh-access-token',
            user: mockUser,
        } as never);

        mockApiRequest.mockRejectedValueOnce(new Error('Logout request failed'));

        renderAuthProvider();

        await waitFor(() => {
            expect(screen.getByText('student@example.com')).toBeInTheDocument();
        });

        const user = userEvent.setup();

        await user.click(screen.getByRole('button', { name: 'Logout' }));

        await waitFor(() => {
            expect(screen.getByText('No user')).toBeInTheDocument();
        });

        expect(mockSetAccessToken).toHaveBeenLastCalledWith(null);
    });
    it('refreshes the session when the tenant changes', async () => {
        // Initial tenant session
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'first-tenant-token',
            user: mockUser,
        } as never);

        const { rerender } = renderAuthProvider();

        await waitFor(() => {
            expect(mockSetAccessToken).toHaveBeenCalledWith(
                'first-tenant-token',
            );
        });

        // Prepare the response for the new tenant
        mockApiRequest.mockResolvedValueOnce({
            accessToken: 'second-tenant-token',
            user: mockUser,
        } as never);

        // Simulate switching to another institution
        mockUseTenant.mockReturnValue({
            tenant: null,
            tenantSlug: 'another-university',
            isLoading: false,
            error: null,
            switchTenant: vi.fn(),
        });

        rerender(
            <AuthProvider>
                <AuthConsumer />
            </AuthProvider>,
        );

        await waitFor(() => {
            expect(mockSetAccessToken).toHaveBeenCalledWith(
                'second-tenant-token',
            );
        });

        expect(mockApiRequest).toHaveBeenCalledTimes(2);
    });
});