import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ResetPasswordPage } from '../ResetPasswordPage';
import { apiRequest, setTenantSlug } from '@/shared/api/httpClient';

vi.mock('@/shared/api/httpClient', () => ({
  apiRequest: vi.fn(),
  setTenantSlug: vi.fn(),
}));

const mockApiRequest = vi.mocked(apiRequest);
const mockSetTenantSlug = vi.mocked(setTenantSlug);

function renderResetPage(initialUrl: string) {
  return render(
    <MemoryRouter initialEntries={[initialUrl]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/login" element={<h1>Login Screen</h1>} />
        <Route path="/forgot-password" element={<h1>Forgot Password Screen</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows an error state when token query parameter is missing', () => {
    renderResetPage('/reset-password');
    expect(screen.getByText(/missing password reset token/i)).toBeInTheDocument();
  });

  it('validates that password and confirm password match before calling API', async () => {
    renderResetPage('/reset-password?token=valid-token-123456&tenant=pacific-tech');
    expect(mockSetTenantSlug).toHaveBeenCalledWith('pacific-tech');

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('New Password'), 'StrongPassword#1');
    await user.type(screen.getByLabelText('Confirm New Password'), 'DifferentPassword#2');
    await user.click(screen.getByRole('button', { name: 'Reset Password' }));

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it('submits new password and displays success confirmation', async () => {
    mockApiRequest.mockResolvedValueOnce({ reset: true } as never);
    renderResetPage('/reset-password?token=valid-token-123456&tenant=demo-university');

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('New Password'), 'NewStrongPass#2026');
    await user.type(screen.getByLabelText('Confirm New Password'), 'NewStrongPass#2026');
    await user.click(screen.getByRole('button', { name: 'Reset Password' }));

    await waitFor(() => {
      expect(screen.getByText(/password has been reset successfully/i)).toBeInTheDocument();
    });

    expect(mockApiRequest).toHaveBeenCalledWith('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        token: 'valid-token-123456',
        password: 'NewStrongPass#2026',
      }),
      skipAuthRefresh: true,
      
    });
  });
});