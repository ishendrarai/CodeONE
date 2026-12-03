import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import Onboarding from '../pages/Onboarding';

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('../services/api', () => ({ default: apiMocks }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', name: 'Asha', email: 'asha@example.com' } }),
}));

function renderOnboarding() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Onboarding />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('platform handle linking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('links the public handle directly and exposes sync controls without a verification dialog', async () => {
    const account = {
      id: 'acc-1',
      platformName: 'codeforces',
      username: 'tourist',
      verificationStatus: 'verified',
      isActive: true,
    };

    apiMocks.get
      .mockResolvedValueOnce({ data: { success: true, data: [] } })
      .mockResolvedValue({ data: { success: true, data: [account] } });
    apiMocks.post.mockResolvedValueOnce({
      data: { success: true, data: { ...account, account } },
    });

    renderOnboarding();

    const input = await screen.findByLabelText(/public codeforces handle/i);
    fireEvent.change(input, { target: { value: 'tourist' } });
    fireEvent.click(screen.getByRole('button', { name: /add handle/i }));

    await waitFor(() => {
      expect(apiMocks.post).toHaveBeenCalledWith('/platform-accounts', {
        platform: 'codeforces',
        username: 'tourist',
      });
    });

    expect(await screen.findByText('@tourist')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sync now/i })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
