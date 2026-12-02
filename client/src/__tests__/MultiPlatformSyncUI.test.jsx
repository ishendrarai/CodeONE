import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Onboarding from '../pages/Onboarding';
import api from '../services/api';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

const apiResponse = (data) => ({ data: { data } });

function renderOnboarding() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Onboarding />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { user: userEvent.setup() };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('multi-platform sync screen', () => {
  it('displays live cards for Codeforces, AtCoder, and Codewars with solved counts and Sync now buttons', async () => {
    const accounts = [
      {
        id: 'acc-cf',
        platformName: 'codeforces',
        username: 'tourist',
        verificationStatus: 'verified',
        isActive: true,
        rating: 3700,
        rank: 'legendary grandmaster',
        solvedCount: 120,
        lastSynced: '2026-12-02T10:00:00.000Z',
      },
      {
        id: 'acc-atc',
        platformName: 'atcoder',
        username: 'chokudai',
        verificationStatus: 'verified',
        isActive: true,
        rating: null,
        rank: 'AC Rank #4165',
        solvedCount: 45,
        lastSynced: '2026-12-02T11:00:00.000Z',
      },
      {
        id: 'acc-cw',
        platformName: 'codewars',
        username: 'g964',
        verificationStatus: 'verified',
        isActive: true,
        rating: 4200,
        rank: '1 kyu',
        solvedCount: 18,
        lastSynced: null,
      },
    ];

    vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
      if (url === '/platform-accounts') return apiResponse(accounts);
      if (url === '/sync/logs' && config?.params?.platformAccountId === 'acc-atc') {
        return apiResponse([{ id: 'log-atc', status: 'partial', recordsFetched: 12 }]);
      }
      return apiResponse([]);
    });

    const post = vi.spyOn(api, 'post').mockResolvedValueOnce(
      apiResponse({ syncLogId: 'log-cw', platformAccountId: 'acc-cw', status: 'running' })
    );

    const { user } = renderOnboarding();

    expect(await screen.findByText('@tourist')).toBeVisible();
    expect(screen.getByText('@chokudai')).toBeVisible();
    expect(screen.getByText('@g964')).toBeVisible();

    expect(screen.getByText('120 solved')).toBeVisible();
    expect(screen.getByText('45 solved')).toBeVisible();
    expect(screen.getByText('18 solved')).toBeVisible();
    expect(screen.getByText('183')).toBeVisible();

    expect(await screen.findByText('Sync completed with partial data.')).toBeVisible();
    expect(screen.getByText('12 records synced')).toBeVisible();

    const syncButtons = await screen.findAllByRole('button', { name: 'Sync now' });
    expect(syncButtons).toHaveLength(3);

    await user.click(syncButtons[2]);
    expect(post).toHaveBeenCalledWith('/sync/platform-accounts/acc-cw');
  });

  it('connects AtCoder directly without challenge dialog', async () => {
    const atcoderAccount = {
      id: 'acc-atc',
      platformName: 'atcoder',
      username: 'chokudai',
      verificationStatus: 'verified',
      isActive: true,
      solvedCount: 0,
      lastSynced: null,
    };

    const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
      if (url === '/platform-accounts') return apiResponse([]);
      return apiResponse([]);
    });

    const post = vi.spyOn(api, 'post').mockImplementationOnce(async () => {
      get.mockImplementation(async (url) => {
        if (url === '/platform-accounts') return apiResponse([atcoderAccount]);
        return apiResponse([]);
      });
      return apiResponse({ account: atcoderAccount, verified: true, verification: null });
    });

    const { user } = renderOnboarding();

    const input = await screen.findByLabelText('Public AtCoder handle');
    await user.type(input, 'chokudai');
    await user.click(screen.getByRole('button', { name: 'Connect AtCoder' }));

    expect(post).toHaveBeenCalledWith('/platform-accounts', {
      platform: 'atcoder',
      username: 'chokudai',
    });
    expect(await screen.findByText('AtCoder handle connected and verified.')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const atcSection = (await screen.findByText('@chokudai')).closest('div').parentElement.parentElement;
    expect(within(atcSection).getByRole('button', { name: 'Sync now' })).toBeEnabled();
  });
});
