import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ApiError, TOKEN_STORAGE_KEY } from '../services/api';
import * as authService from '../services/authService';
import * as dashboardService from '../services/dashboardService';
import * as incidentService from '../services/incidentService';
import App from '../App';

vi.mock('../services/authService');
vi.mock('../services/dashboardService');
vi.mock('../services/incidentService');

const VALID_RESET_TOKEN = 'a'.repeat(64);

function renderRoute(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

describe('Authentication, Forgot Password, and Reset Password UI flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();

    dashboardService.fetchDashboardSummary.mockResolvedValue({
      success: true,
      data: {
        summary: {
          totalIncidents: 0,
          openIncidents: 0,
          investigatingIncidents: 0,
          criticalIncidents: 0,
          resolvedIncidents: 0,
          closedIncidents: 0,
        },
      },
    });
    incidentService.fetchIncidents.mockResolvedValue({
      success: true,
      data: { incidents: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 0 } },
    });
  });

  it('validates Login inputs (including 72-byte cap), links to Forgot Password, and signs in via API', async () => {
    const user = userEvent.setup();
    authService.loginAccount.mockResolvedValue({
      success: true,
      data: {
        user: { id: '6766c9f4b3e2a10012345601', name: 'Atharv Harde', email: 'atharv@example.com' },
        accessToken: 'jwt-access-token',
        tokenType: 'Bearer',
        expiresIn: 3600,
      },
    });

    renderRoute('/login');

    expect(screen.getByRole('heading', { name: 'Sign in to IncidentDesk' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
    expect(screen.queryByText(/remember email/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getAllByAltText('IncidentDesk').every((el) => el.tagName === 'IMG')).toBe(true);

    // Empty submit validation
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();

    // Multibyte 72-byte check
    const emailInput = screen.getByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/^password/i);
    fireEvent.change(emailInput, { target: { value: 'atharv@example.com' } });
    fireEvent.change(passwordInput, { target: { value: '₹'.repeat(25) } });
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText(/cannot exceed 72 utf-8 bytes/i)).toBeInTheDocument();

    // Valid login submits to backend and navigates to Dashboard
    fireEvent.change(passwordInput, { target: { value: 'StrongPassword123' } });
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(authService.loginAccount).toHaveBeenCalledWith({
      email: 'atharv@example.com',
      password: 'StrongPassword123',
    });
    expect(window.sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBe('jwt-access-token');
    expect(window.localStorage.length).toBe(0);
  });

  it('shows promotional landing first on mobile/tablet (<1024px) and reveals auth card on Sign In / Create Account click', async () => {
    const user = userEvent.setup();
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(max-width: 1023px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const { unmount } = renderRoute('/login');

      // Landing content visible; Login card initially hidden
      expect(
        screen.getByRole('heading', {
          name: /calm, structured incident response for software teams/i,
        })
      ).toBeInTheDocument();
      expect(screen.getByText('Structured Incident Lifecycle')).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Sign in to IncidentDesk' })
      ).not.toBeInTheDocument();

      // Clicking Sign In reveals the Login card and Back to overview control
      await user.click(screen.getByRole('button', { name: 'Sign In' }));
      expect(screen.getByRole('heading', { name: 'Sign in to IncidentDesk' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /back to overview/i })).toBeInTheDocument();

      // Returning to overview hides card again cleanly
      await user.click(screen.getByRole('button', { name: /back to overview/i }));
      await waitFor(() => {
        expect(
          screen.queryByRole('heading', { name: 'Sign in to IncidentDesk' })
        ).not.toBeInTheDocument();
      });
      unmount();

      // Register route shows Create Account CTA on mobile/tablet
      renderRoute('/register');
      expect(
        screen.queryByRole('heading', { name: 'Create your account' })
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create Account' }));
      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('validates Register page fields and creates an account through POST /api/auth/register', async () => {
    const user = userEvent.setup();
    authService.registerAccount.mockResolvedValue({
      success: true,
      data: {
        user: { id: '6766c9f4b3e2a10012345601', name: 'Atharv Harde', email: 'atharv@example.com' },
        accessToken: 'registered-jwt-token',
        tokenType: 'Bearer',
        expiresIn: 3600,
      },
    });

    renderRoute('/register');

    const nameInput = screen.getByLabelText(/full name/i);
    const emailInput = screen.getByLabelText(/work email/i);
    const passwordInput = screen.getByLabelText(/^password/i);
    const confirmInput = screen.getByLabelText(/^confirm password/i);

    fireEvent.change(nameInput, { target: { value: 'A' } });
    fireEvent.change(emailInput, { target: { value: 'bad-email' } });
    fireEvent.change(passwordInput, { target: { value: 'StrongPassword123' } });
    fireEvent.change(confirmInput, { target: { value: 'DifferentPass123' } });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Name must be between 2 and 80 characters')).toBeInTheDocument();
    expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Atharv Harde' } });
    fireEvent.change(emailInput, { target: { value: 'atharv@example.com' } });
    fireEvent.change(confirmInput, { target: { value: 'StrongPassword123' } });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(authService.registerAccount).toHaveBeenCalledWith({
      name: 'Atharv Harde',
      email: 'atharv@example.com',
      password: 'StrongPassword123',
    });
  });

  it('validates Forgot Password email and displays non-enumerating generic success confirmation', async () => {
    const user = userEvent.setup();
    const genericMsg =
      'If an account exists for this email address, password reset instructions will be sent.';
    authService.forgotPasswordRequest.mockResolvedValue({
      success: true,
      message: genericMsg,
    });

    renderRoute('/forgot-password');

    expect(screen.getByRole('heading', { name: 'Forgot your password?' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(screen.getByText('Email is required')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/registered email/i), {
      target: { value: 'invalid-email' },
    });
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/registered email/i), {
      target: { value: 'someone@example.com' },
    });
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(genericMsg);
    });
    expect(authService.forgotPasswordRequest).toHaveBeenCalledWith({
      email: 'someone@example.com',
    });
  });

  it('strips the reset token from the browser URL via History API and never persists it in web storage', () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    window.history.pushState({}, '', `/reset-password?token=${VALID_RESET_TOKEN}`);

    renderRoute(`/reset-password?token=${VALID_RESET_TOKEN}`);

    expect(screen.getByRole('heading', { name: 'Create a new password' })).toBeInTheDocument();
    expect(replaceStateSpy).toHaveBeenCalledWith({}, document.title, '/reset-password');
    expect(window.location.search).toBe('');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    replaceStateSpy.mockRestore();
  });

  it('shows Invalid Reset Link state when token is missing or malformed', () => {
    renderRoute('/reset-password');
    expect(screen.getByRole('heading', { name: 'Invalid reset link' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /request a new reset link/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  it('handles expired reset token server responses with dedicated Expired Reset Link state', async () => {
    const user = userEvent.setup();
    authService.resetPasswordRequest.mockRejectedValue(
      new ApiError('This password reset link has expired. Please request a new link.', {
        status: 400,
      })
    );

    renderRoute(`/reset-password?token=${VALID_RESET_TOKEN}`);
    expect(screen.getByRole('heading', { name: 'Create a new password' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^new password/i), {
      target: { value: 'NewSecurePassword123' },
    });
    fireEvent.change(screen.getByLabelText(/^confirm new password/i), {
      target: { value: 'NewSecurePassword123' },
    });
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Reset link expired' })).toBeInTheDocument();
    });
  });

  it('resets password, clears prior session token, navigates to /login, and allows login with new password', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'old-session-token');
    authService.fetchCurrentUser.mockResolvedValue({
      success: true,
      data: {
        user: { id: '6766c9f4b3e2a10012345601', name: 'Atharv Harde', email: 'atharv@example.com' },
      },
    });
    authService.resetPasswordRequest.mockResolvedValue({
      success: true,
      message: 'Password updated successfully.',
    });
    authService.loginAccount.mockResolvedValue({
      success: true,
      data: {
        user: { id: '6766c9f4b3e2a10012345601', name: 'Atharv Harde', email: 'atharv@example.com' },
        accessToken: 'fresh-jwt-after-reset',
        tokenType: 'Bearer',
        expiresIn: 3600,
      },
    });

    renderRoute(`/reset-password?token=${VALID_RESET_TOKEN}`);

    const newPwd = screen.getByLabelText(/^new password/i);
    const confirmPwd = screen.getByLabelText(/^confirm new password/i);

    // Mismatch check
    fireEvent.change(newPwd, { target: { value: 'NewSecurePassword123' } });
    fireEvent.change(confirmPwd, { target: { value: 'MismatchPassword123' } });
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();

    // Valid submit
    fireEvent.change(confirmPwd, { target: { value: 'NewSecurePassword123' } });
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign in to IncidentDesk' })).toBeInTheDocument();
    });
    expect(authService.resetPasswordRequest).toHaveBeenCalledWith({
      token: VALID_RESET_TOKEN,
      newPassword: 'NewSecurePassword123',
    });
    expect(window.sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(
      screen.getByText(/your password has been updated\. sign in with your new password/i)
    ).toBeInTheDocument();

    // Sign in with new password
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'atharv@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'NewSecurePassword123' },
    });
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBe('fresh-jwt-after-reset');
  });
});
