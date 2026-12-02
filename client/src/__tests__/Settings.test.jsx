import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Settings from '../pages/Settings';
import LoginPage from '../pages/LoginPage';
import api from '../services/api';

const { updateProfile, logout } = vi.hoisted(() => ({ updateProfile: vi.fn(), logout: vi.fn() }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'local-user' }, updateProfile, logout }),
}));

const profile = {
  id: 'local-user',
  name: 'Sample User',
  email: 'test@example.com',
  settings: {
    timezone: 'Asia/Kolkata',
    privacy: { profileVisibility: 'private', showRatings: true, showSolvedHistory: false, showPlatformHandles: true },
    notifications: { emailContestReminders: true, emailWeeklyDigest: false, inAppContestReminders: true, inAppStreakAlerts: false, inAppGoalUpdates: true },
  },
};
const response = (data) => ({ data: { data } });

function showSettings() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.spyOn(api, 'get').mockImplementation((path) => {
    if (path === '/users/me/sessions') return Promise.resolve(response({ sessions: [] }));
    if (path === '/users/me/security-activity') {
      return Promise.resolve(response({ logs: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } }));
    }
    return Promise.resolve(response(profile));
  });
  return {
    user: userEvent.setup(),
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/settings']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route path="/settings" element={<Settings />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

describe('account settings', () => {
  it('waits for logout, then returns to login', async () => {
    let completeLogout;
    logout.mockImplementationOnce(() => new Promise((resolve) => { completeLogout = resolve; }));
    const { user } = showSettings();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(logout).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Signing out…' })).toBeDisabled();

    completeLogout();
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
  });

  it('shows a warning on login when the server does not confirm logout', async () => {
    logout.mockRejectedValueOnce(new Error('Network error'));
    const { user } = showSettings();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-out could not be confirmed');
  });

  it('loads the stored timezone and saves updates using the settings payload', async () => {
    const { user } = showSettings();
    let complete;
    const patch = vi.spyOn(api, 'patch').mockImplementation(() => new Promise((resolve) => { complete = resolve; }));
    const timezone = await screen.findByLabelText('Account timezone');
    expect(timezone).toHaveValue('Asia/Kolkata');

    await user.clear(timezone);
    await user.type(timezone, 'America/New_York');
    await user.click(screen.getByRole('button', { name: 'Save timezone' }));
    expect(patch).toHaveBeenCalledWith('/users/me', { settings: { timezone: 'America/New_York' } });
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();

    complete(response({ ...profile, settings: { ...profile.settings, timezone: 'America/New_York' } }));
    expect(await screen.findByText('Timezone saved.')).toBeVisible();
  });

  it('rejects a timezone outside the IANA database', async () => {
    const { user } = showSettings();
    const patch = vi.spyOn(api, 'patch');
    const timezone = await screen.findByLabelText('Account timezone');

    await user.clear(timezone);
    await user.type(timezone, 'Not/A_Timezone');
    await user.click(screen.getByRole('button', { name: 'Save timezone' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid IANA timezone');
    expect(timezone).toHaveAttribute('aria-invalid', 'true');
    expect(patch).not.toHaveBeenCalled();
  });

  it('shows API errors and retains unsaved timezone input for retry', async () => {
    const { user } = showSettings();
    vi.spyOn(api, 'patch').mockRejectedValue({
      response: { data: { error: { message: 'The settings service is unavailable.' } } },
    });
    const timezone = await screen.findByLabelText('Account timezone');

    await user.clear(timezone);
    await user.type(timezone, 'UTC');
    await user.click(screen.getByRole('button', { name: 'Save timezone' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The settings service is unavailable.');
    expect(timezone).toHaveValue('UTC');
    expect(screen.getByRole('button', { name: 'Save timezone' })).toBeEnabled();
  });

  it('loads and saves privacy controls without sending unrelated settings', async () => {
    const { user } = showSettings();
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(response({
      ...profile,
      settings: {
        ...profile.settings,
        privacy: { ...profile.settings.privacy, profileVisibility: 'public' },
      },
    }));
    const visibility = await screen.findByLabelText('Profile visibility');

    expect(visibility).toHaveValue('private');
    expect(screen.getByLabelText('Show ratings')).toBeChecked();
    expect(screen.getByLabelText('Show solved history')).not.toBeChecked();
    await user.selectOptions(visibility, 'public');
    await user.click(screen.getByRole('button', { name: 'Save privacy controls' }));

    expect(patch).toHaveBeenCalledWith('/users/me', {
      settings: {
        privacy: {
          profileVisibility: 'public',
          showRatings: true,
          showSolvedHistory: false,
          showPlatformHandles: true,
        },
      },
    });
    expect(await screen.findByText('Privacy Controls saved.')).toBeVisible();
  });

  it('saves notification preferences as nested boolean settings', async () => {
    const { user } = showSettings();
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(response(profile));
    const emailDigest = await screen.findByLabelText('Email weekly digest');

    expect(emailDigest).not.toBeChecked();
    await user.click(emailDigest);
    await user.click(screen.getByRole('button', { name: 'Save notification preferences' }));

    expect(patch).toHaveBeenCalledWith('/users/me', {
      settings: {
        notifications: {
          emailContestReminders: true,
          emailWeeklyDigest: true,
          inAppContestReminders: true,
          inAppStreakAlerts: false,
          inAppGoalUpdates: true,
        },
      },
    });
    expect(await screen.findByText('Notification Toggles saved.')).toBeVisible();
  });

  it('requires DELETE confirmation before sending an account deletion request', async () => {
    const { user } = showSettings();
    const remove = vi.spyOn(api, 'delete').mockResolvedValue({ data: { success: true } });

    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete your account?' });
    const confirmInput = screen.getByLabelText('Type DELETE to confirm');
    const confirmButton = screen.getByRole('button', { name: 'Permanently delete' });

    expect(confirmButton).toBeDisabled();
    await user.type(confirmInput, 'DELETE');
    expect(confirmButton).toBeEnabled();
    await user.click(confirmButton);

    expect(remove).toHaveBeenCalledWith('/users/me', {
      data: { confirmText: 'DELETE', password: undefined },
    });
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(dialog).not.toBeInTheDocument();
  });

  it('auto-detects the browser timezone into the Account timezone field', async () => {
    const { user } = showSettings();
    const timezone = await screen.findByLabelText('Account timezone');
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

    await user.clear(timezone);
    await user.click(screen.getByRole('button', { name: 'Auto-detect' }));

    expect(timezone).toHaveValue(detected);
    expect(screen.getByText(`Detected timezone: ${detected}`)).toBeVisible();
  });
});
