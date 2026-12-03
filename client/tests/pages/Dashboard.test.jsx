import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from '../../src/pages/Dashboard';

globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', name: 'Ish' } }),
}));

vi.mock('../../src/hooks/useAnalytics', () => ({
  useDashboard: () => ({
    isPending: false,
    data: {
      totalSolved: 12,
      totalSubmissions: 20,
      acceptedSubmissions: 14,
      currentStreak: 3,
      longestStreak: 5,
      platformBreakdown: {
        codeforces: { solvedCount: 9 },
        leetcode: { solvedCount: 2 },
        codechef: { solvedCount: 1 },
      },
      difficultyBreakdown: { easy: 6, medium: 4, hard: 2 },
      heatmap: [
        { date: '2026-01-01', count: 2, level: 2 },
        { date: '2026-01-02', count: 0, level: 0 },
      ],
      ratingHistory: [{ platform: 'codeforces', newRating: 1500, recordedAt: '2026-01-01T00:00:00Z' }],
      topicMastery: [{ topic: 'dp', solved: 4, attempts: 5, accuracy: 80 }],
      recentSubmissions: [],
      upcomingContests: [],
    },
  }),
}));

vi.mock('../../src/hooks/useProfile', () => ({
  usePlatformAccounts: () => ({
    data: [{ id: 'acc-1', platformName: 'codeforces', username: 'tourist', rating: 3500, rank: 'legendary grandmaster' }],
  }),
}));

vi.mock('../../src/hooks/usePlatformSync', () => ({
  usePlatformSync: () => ({
    isSyncing: false,
    start: { mutate: vi.fn(), isPending: false },
  }),
}));

describe('Dashboard Page', () => {
  it('renders live dashboard stats, heatmap with ISO dates, and charts without crashing', () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(screen.getByText(/Welcome back, Ish/i)).toBeInTheDocument();
    expect(screen.getByText('Yearly Activity Heatmap')).toBeInTheDocument();
    expect(screen.getByText('Difficulty Breakdown')).toBeInTheDocument();
    expect(screen.getByText('dp')).toBeInTheDocument();
    const platformCards = within(screen.getByRole('region', { name: 'Solved by platform' }));
    const leetcodeCard = within(platformCards.getByRole('heading', { name: 'LeetCode' }).parentElement);
    const codechefCard = within(platformCards.getByRole('heading', { name: 'CodeChef' }).parentElement);
    expect(leetcodeCard.getByText('2')).toBeInTheDocument();
    expect(codechefCard.getByText('1')).toBeInTheDocument();
  });
});
