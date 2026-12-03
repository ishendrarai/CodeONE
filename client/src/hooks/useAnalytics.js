/**
 * src/hooks/useAnalytics.js
 * Layer: Frontend / Custom Hooks (TanStack Query)
 * Responsibility: Manages server-state caching for dashboard KPI summary, streaks, heatmaps, and ratings.
 * Interaction: Invokes analyticsService; powers Dashboard and Analytics pages.
 */

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchDashboardSummary,
  fetchStreakAnalytics,
  fetchPlatformAnalytics,
  fetchRatingTrajectories,
  fetchTopicMastery,
} from '../services/analyticsService';

export function useDashboard() {
  const query = useQuery({
    queryKey: ['analytics', 'dashboard'],
    queryFn: fetchDashboardSummary,
    staleTime: 5 * 60 * 1000,
  });
  const { timezone, localDate } = query.data || {};
  const { refetch } = query;

  useEffect(() => {
    if (!timezone || !localDate) return undefined;
    const formatter = new Intl.DateTimeFormat('en', {
      timeZone: timezone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    let checkedDate = localDate;

    function refreshOnDateChange() {
      const { year, month, day } = Object.fromEntries(
        formatter.formatToParts(new Date()).map(({ type, value }) => [type, value])
      );
      const today = `${year}-${month}-${day}`;
      if (today !== checkedDate) {
        checkedDate = today;
        refetch({ cancelRefetch: false });
      }
    }

    refreshOnDateChange();
    const timer = window.setInterval(refreshOnDateChange, 15000);
    document.addEventListener('visibilitychange', refreshOnDateChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshOnDateChange);
    };
  }, [timezone, localDate, refetch]);

  return query;
}

export function useStreakData(year) {
  return useQuery({
    queryKey: ['analytics', 'streaks', year],
    queryFn: () => fetchStreakAnalytics(year),
    staleTime: 5 * 60 * 1000,
  });
}

export function usePlatformAnalytics(platform) {
  return useQuery({
    queryKey: ['analytics', 'platform', platform],
    queryFn: () => fetchPlatformAnalytics(platform),
    enabled: !!platform,
    staleTime: 10 * 60 * 1000,
  });
}

export function useRatingTrajectories(platform = null) {
  return useQuery({
    queryKey: ['analytics', 'ratings', platform],
    queryFn: () => fetchRatingTrajectories(platform),
    staleTime: 15 * 60 * 1000,
  });
}

export function useTopicMastery() {
  return useQuery({
    queryKey: ['analytics', 'topics'],
    queryFn: fetchTopicMastery,
    staleTime: 10 * 60 * 1000,
  });
}
