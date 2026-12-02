/**
 * src/hooks/useContests.js
 * Layer: Frontend / Custom Hooks (TanStack Query)
 * Responsibility: Manages server-state caching for upcoming and past contests calendar.
 * Interaction: Invokes contestService; powers Contests page.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchContests,
  fetchContestParticipations,
  setContestReminder,
} from '../services/contestService';

export function useContests(params = {}) {
  return useQuery({
    queryKey: ['contests', params],
    queryFn: () => fetchContests(params),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useSetContestReminder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ contestId, enabled }) => setContestReminder(contestId, enabled),
    onMutate: async ({ contestId, enabled }) => {
      await queryClient.cancelQueries({ queryKey: ['contests'] });
      const previousQueries = queryClient.getQueriesData({ queryKey: ['contests'] });
      previousQueries.forEach(([queryKey, contests]) => {
        if (Array.isArray(contests)) {
          queryClient.setQueryData(
            queryKey,
            contests.map((contest) =>
              contest.id === contestId ? { ...contest, isReminded: enabled } : contest,
            ),
          );
        }
      });
      return { previousQueries };
    },
    onError: (_error, _variables, context) => {
      context?.previousQueries?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['contests'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useContestParticipations(params = {}) {
  return useQuery({
    queryKey: ['contests', 'participations', params],
    queryFn: () => fetchContestParticipations(params),
    staleTime: 15 * 60 * 1000,
  });
}

