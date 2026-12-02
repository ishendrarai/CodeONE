import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../context/AuthContext';

const authServiceMocks = vi.hoisted(() => ({
  loginUser: vi.fn(),
  logoutUser: vi.fn(),
  refreshSession: vi.fn(),
  registerUser: vi.fn(),
  getCurrentUserProfile: vi.fn(),
}));

vi.mock('../services/authService', () => ({
  loginUser: authServiceMocks.loginUser,
  logoutUser: authServiceMocks.logoutUser,
  refreshSession: authServiceMocks.refreshSession,
  registerUser: authServiceMocks.registerUser,
}));

vi.mock('../services/userService', () => ({
  getCurrentUserProfile: authServiceMocks.getCurrentUserProfile,
}));

function RegistrationHarness() {
  const { register } = useAuth();

  return (
    <button
      type="button"
      onClick={() => {
        void register({
          name: 'Astha Goswami',
          email: 'astha@example.com',
          handle: 'astha_01',
          password: 'StrongPass123!',
          timezone: 'Asia/Kolkata',
        });
      }}
    >
      Register
    </button>
  );
}

describe('AuthContext registration', () => {
  it('forwards signup handle and timezone to the registration API', async () => {
    authServiceMocks.refreshSession.mockRejectedValue({ response: { status: 401 } });
    authServiceMocks.registerUser.mockResolvedValue({
      accessToken: 'access-token',
      user: {
        id: 'user-id',
        name: 'Astha Goswami',
        email: 'astha@example.com',
      },
    });

    render(
      <AuthProvider>
        <RegistrationHarness />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Register' }));

    await waitFor(() => {
      expect(authServiceMocks.registerUser).toHaveBeenCalledWith({
        name: 'Astha Goswami',
        email: 'astha@example.com',
        password: 'StrongPass123!',
        handle: 'astha_01',
        timezone: 'Asia/Kolkata',
      });
    });
  });
});
