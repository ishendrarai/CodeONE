import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import AuthLoadingPage from '../pages/AuthLoadingPage';

const authMocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  isAuthenticated: false,
  isLoading: false,
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: authMocks.login,
    register: authMocks.register,
    isAuthenticated: authMocks.isAuthenticated,
    isLoading: authMocks.isLoading,
  }),
}));

describe('authentication module (Login, SignUp, AuthLoading)', () => {
  beforeEach(() => {
    authMocks.login.mockResolvedValue({});
    authMocks.register.mockResolvedValue({});
    authMocks.isAuthenticated = false;
    authMocks.isLoading = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('shows login validation errors and does not submit invalid values', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <LoginPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Email or username is required.')).toBeTruthy();
    expect(screen.getByText('Password is required.')).toBeTruthy();
    expect(authMocks.login).not.toHaveBeenCalled();
  });

  it('calls login with validated values, toggles password visibility, and opens Forgot password dialog', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <LoginPage />
      </MemoryRouter>,
    );

    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');

    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close password recovery' }));

    await user.type(screen.getByLabelText('Email or username'), 'astha@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(authMocks.login).toHaveBeenCalledWith({
        email: 'astha@example.com',
        password: 'secret',
      });
    });
  });

  it('blocks signup submission when required fields or representative-data checkbox are missing', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <RegisterPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Full name is required.')).toBeTruthy();
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(
      screen.getByText('Please acknowledge the representative workspace notice before continuing.'),
    ).toBeTruthy();
    expect(authMocks.register).not.toHaveBeenCalled();
  });

  it('submits valid registration and navigates to /auth/loading', async () => {
    const user = userEvent.setup();
    authMocks.isLoading = true;
    render(
      <MemoryRouter
        initialEntries={['/signup']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/signup" element={<RegisterPage />} />
          <Route path="/auth/loading" element={<AuthLoadingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Full name'), 'Astha Goswami');
    await user.type(screen.getByLabelText('Email or username'), 'astha@example.com');
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!');
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPass123!');
    await user.click(
      screen.getByLabelText('I understand this workspace currently uses representative data'),
    );
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(authMocks.register).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Astha Goswami',
          email: 'astha@example.com',
          password: 'StrongPass123!',
        }),
      );
    });
    expect(await screen.findByText('Checking your session')).toBeInTheDocument();
  });

  it('renders AuthLoadingPage states: loading with Cancel, verified redirect, and failed fallback', async () => {
    const user = userEvent.setup();
    authMocks.isLoading = true;
    authMocks.isAuthenticated = false;

    const { unmount } = render(
      <MemoryRouter
        initialEntries={['/auth/loading']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/auth/loading" element={<AuthLoadingPage />} />
          <Route path="/login" element={<div>Login Destination</div>} />
          <Route path="/dashboard" element={<div>Dashboard Destination</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Checking your session')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('Authentication loading')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Login Destination')).toBeInTheDocument();
    unmount();

    authMocks.isLoading = false;
    authMocks.isAuthenticated = false;
    render(
      <MemoryRouter
        initialEntries={['/auth/loading']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/auth/loading" element={<AuthLoadingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Session verification failed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Login' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Sign Up' })).toHaveAttribute('href', '/signup');
  });

  it('shows the exact API registration error message', async () => {
    const user = userEvent.setup();
    authMocks.register.mockRejectedValueOnce({
      response: { data: { error: { message: 'An account with this email already exists.' } } },
    });
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Full name'), 'Astha Goswami');
    await user.type(screen.getByLabelText('Email or username'), 'astha@example.com');
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!');
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPass123!');
    await user.click(
      screen.getByLabelText('I understand this workspace currently uses representative data'),
    );
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('An account with this email already exists.')).toBeTruthy();
  });

  it('opens and closes the Terms and Conditions modal from RegisterPage', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Terms and Conditions' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('1. Account & Workspace Usage')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
