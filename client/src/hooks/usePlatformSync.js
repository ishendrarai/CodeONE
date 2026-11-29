import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getPlatformSyncLogs, startPlatformSync } from '../services/userService';

export const SYNC_POLL_INTERVAL = 2500;

function isActive(job) {
  return job?.status === 'pending' || job?.status === 'running';
}

export function usePlatformSync(accountId) {
  const queryClient = useQueryClient();
  const queryKey = ['sync', 'platform-accounts', accountId];
  const accountsKey = ['platform-accounts'];

  const logs = useQuery({
    queryKey,
    staleTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const previous = queryClient.getQueryData(queryKey);
      const records = await getPlatformSyncLogs(accountId, signal);
      const tracked = records.find((record) => record.id === previous?.id);
      const job = isActive(previous) ? tracked || records[0] : records[0];
      if (job && !isActive(job) &&
          (previous?.id !== job.id || previous?.status !== job.status)) {
        void queryClient.invalidateQueries({ queryKey: accountsKey });
        void queryClient.invalidateQueries({ queryKey: ['analytics'] });
      }
      return job || null;
    },
    refetchInterval: ({ state }) => {
      if (!isActive(state.data)) return false;
      const status = state.error?.response?.status;
      if (status === 429) {
        const retryAfter = Number(state.error.response.headers?.['retry-after']) || 60;
        return Math.max(SYNC_POLL_INTERVAL, retryAfter * 1000);
      }
      if (status >= 400 && status < 500 && status !== 408) return false;
      return Math.min(30_000, SYNC_POLL_INTERVAL * 2 ** Math.max(0, state.fetchFailureCount - 1));
    },
  });

  const start = useMutation({
    mutationFn: () => startPlatformSync(accountId),
    onMutate: () => queryClient.cancelQueries({ queryKey }),
    onSuccess: ({ syncLogId, ...job }) => queryClient.setQueryData(queryKey, { ...job, id: syncLogId }),
    onError: (error) => {
      if (error?.response?.status === 409) return logs.refetch();
    },
  });

  return { logs, start, active: isActive(logs.data) };
}
