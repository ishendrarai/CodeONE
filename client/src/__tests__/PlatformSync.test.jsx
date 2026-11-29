import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SYNC_POLL_INTERVAL, usePlatformSync } from '../hooks/usePlatformSync';
import api from '../services/api';

const job = { id: 'sync-log', platformAccountId: 'platform-account', status: 'running' };
const accepted = { data: { data: { syncLogId: job.id, platformAccountId: job.platformAccountId, status: 'running' } } };
const response = (...jobs) => ({ data: { data: jobs } });

function renderSync() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return renderHook(() => {
    const sync = usePlatformSync(job.platformAccountId);
    return { ...sync, logs: { ...sync.logs } };
  }, { wrapper });
}

async function tick(ms = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms + 1); });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('platform sync polling', () => {
  it.each(['success', 'failed', 'partial', 'rate_limited'])('stops polling at %s and tracks the accepted job', async (status) => {
    const get = vi.spyOn(api, 'get')
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(response(job))
      .mockResolvedValueOnce(response({ ...job, status }));
    const post = vi.spyOn(api, 'post').mockResolvedValue(accepted);
    const { result } = renderSync();
    await tick();

    expect(result.current.logs.data).toBeNull();
    await act(async () => { await result.current.start.mutateAsync(); });
    await tick();
    expect(post).toHaveBeenCalledWith('/sync/platform-accounts/platform-account');
    expect(result.current.active).toBe(true);

    await tick(SYNC_POLL_INTERVAL);
    expect(result.current.logs.data.status).toBe('running');
    expect(get).toHaveBeenNthCalledWith(2, '/sync/logs', {
      params: { platformAccountId: job.platformAccountId },
      signal: expect.any(AbortSignal),
    });
    await tick(SYNC_POLL_INTERVAL);
    expect(result.current.logs.data.status).toBe(status);
    expect(result.current.active).toBe(false);

    await tick(SYNC_POLL_INTERVAL * 2);
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('resumes an active job and retries status polling after a network error', async () => {
    const get = vi.spyOn(api, 'get')
      .mockResolvedValueOnce(response(job))
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce(response({ ...job, status: 'success' }));
    const { result } = renderSync();

    await tick();
    expect(result.current.active).toBe(true);
    await tick(SYNC_POLL_INTERVAL);
    expect(get).toHaveBeenCalledTimes(2);
    await tick();
    expect(result.current.logs.error?.message).toBe('connection lost');
    await tick(SYNC_POLL_INTERVAL);
    expect(result.current.logs.data.status).toBe('success');
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('aborts an in-flight poll on unmount and sends no further requests', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce(response(job)).mockImplementationOnce(() => new Promise(() => {}));
    const { unmount } = renderSync();
    await tick();
    await tick(SYNC_POLL_INTERVAL);
    const signal = get.mock.calls[1][1].signal;
    expect(signal.aborted).toBe(false);

    unmount();
    expect(signal.aborted).toBe(true);
    await tick(SYNC_POLL_INTERVAL * 2);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
