import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ContestCountdown from '../components/contests/ContestCountdown';
import NotificationBell from '../components/notifications/NotificationBell';
import ContestHub from '../pages/ContestHub';

const serviceMocks = vi.hoisted(() => ({
  fetchContests: vi.fn(),
  setContestReminder: vi.fn(),
  fetchNotifications: vi.fn(),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
}));

vi.mock('../services/contestService', () => ({
  fetchContests: serviceMocks.fetchContests,
  fetchContestParticipations: vi.fn(),
  setContestReminder: serviceMocks.setContestReminder,
}));

vi.mock('../services/notificationService', () => ({
  fetchNotifications: serviceMocks.fetchNotifications,
  markNotificationAsRead: serviceMocks.markNotificationAsRead,
  markAllNotificationsAsRead: serviceMocks.markAllNotificationsAsRead,
}));

function renderWithQueryClient(ui) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('contest hub and notifications', () => {
  beforeEach(() => {
    serviceMocks.fetchContests.mockResolvedValue([]);
    serviceMocks.setContestReminder.mockResolvedValue({ enabled: true });
    serviceMocks.fetchNotifications.mockResolvedValue({
      notifications: [
        {
          id: 'notice-1',
          title: 'Contest reminder enabled',
          body: 'Contest starts soon.',
          type: 'contest_reminder',
          createdAt: '2026-12-01T10:00:00.000Z',
          readAt: null,
        },
        {
          id: 'notice-2',
          title: 'Sync complete',
          body: 'Your profile is up to date.',
          type: 'sync_update',
          createdAt: '2026-12-01T09:00:00.000Z',
          readAt: null,
        },
      ],
      unreadCount: 2,
      total: 2,
    });
    serviceMocks.markNotificationAsRead.mockResolvedValue({});
    serviceMocks.markAllNotificationsAsRead.mockResolvedValue({ updatedCount: 2 });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders a live countdown and ticks every second', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T00:00:00.000Z'));
    render(
      <ContestCountdown
        targetTime="2026-12-02T01:00:10.000Z"
        durationSeconds={7200}
      />,
    );

    expect(screen.getByText('1h 0m 10s')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11000);
    });
    expect(screen.getByText('Starting Soon · 0h 59m 59s')).toBeTruthy();
  });

  it('optimistically enables a contest reminder and calls the API', async () => {
    let resolveReminder;
    serviceMocks.fetchContests.mockResolvedValue([
      {
        id: 'contest-1',
        name: 'Codeforces Round #1',
        platform: 'codeforces',
        startTime: '2026-12-02T12:00:00.000Z',
        durationSeconds: 7200,
        url: 'https://codeforces.com/contest/1',
        isReminded: false,
      },
    ]);
    serviceMocks.setContestReminder.mockImplementation(
      () => new Promise((resolve) => { resolveReminder = resolve; }),
    );
    const user = userEvent.setup();
    renderWithQueryClient(<ContestHub />);

    await user.click(await screen.findByRole('button', { name: 'Remind Me' }));
    expect(screen.getByRole('button', { name: 'Reminded' })).toBeTruthy();
    expect(serviceMocks.setContestReminder).toHaveBeenCalledWith('contest-1', true);

    await act(async () => {
      resolveReminder({ contestId: 'contest-1', enabled: true });
    });
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Reminder enabled.'));
  });

  it('shows unread badge and marks a notification read from the drawer', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<NotificationBell />);

    const bell = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    expect(bell.textContent).toContain('2');
    await user.click(bell);

    expect(await screen.findByRole('dialog', { name: 'Notifications' })).toBeTruthy();
    expect(screen.getByText('Contest reminder enabled')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Mark as read' })[0]);

    expect(serviceMocks.markNotificationAsRead).toHaveBeenCalledWith('notice-1');
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeTruthy();
  });
});
