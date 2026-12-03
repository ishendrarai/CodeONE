import { act, renderHook } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { expect, test, vi } from 'vitest';
import { useDashboard } from '../../src/hooks/useAnalytics';

vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn() }));

test('refreshes the dashboard when the saved timezone crosses midnight', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2025-12-01T18:29:30Z'));
    const refetch = vi.fn();
    useQuery.mockReturnValue({
      data: { timezone: 'Asia/Kolkata', localDate: '2025-12-01' },
      refetch,
    });
    const { unmount } = renderHook(useDashboard);

    act(() => vi.advanceTimersByTime(15000));
    expect(refetch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(15000));
    expect(refetch).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(60000));
    expect(refetch).toHaveBeenCalledOnce();
    unmount();
  } finally {
    vi.useRealTimers();
  }
});
