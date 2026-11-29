import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Onboarding from '../pages/Onboarding';
import api from '../services/api';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'local-user' } }) }));

const account = {
  id: 'platform-account',
  platformName: 'codeforces',
  username: 'sample_handle',
  verificationStatus: 'unverified',
  isActive: true,
};
const verification = { challengeCode: 'a'.repeat(64) };
const apiResponse = (data) => ({ data: { data } });

beforeEach(() => {
  // jsdom does not implement the browser's modal dialog methods.
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
  }
});

function showAccounts(initial = []) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const get = vi.spyOn(api, 'get').mockResolvedValue(apiResponse(initial));

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Onboarding />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { get, user: userEvent.setup() };
}

describe('platform verification', () => {
  it('links the public handle, displays the issued code, and updates only after verification succeeds', async () => {
    const { get, user } = showAccounts();
    let finishVerification;
    const post = vi.spyOn(api, 'post')
      .mockImplementationOnce(async () => {
        get.mockResolvedValue(apiResponse([account]));
        return apiResponse({ account, verification });
      })
      .mockImplementationOnce(() => new Promise((resolve) => { finishVerification = resolve; }));

    await user.type(await screen.findByLabelText('Public Codeforces handle'), account.username);
    await user.click(screen.getByRole('button', { name: 'Add handle' }));
    expect(post).toHaveBeenNthCalledWith(1, '/platform-accounts', { platform: 'codeforces', username: account.username });
    const dialog = await screen.findByRole('dialog', { name: 'Verify handle ownership' });
    expect(within(dialog).getByText(verification.challengeCode)).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: 'Verify profile' }));
    expect(post).toHaveBeenNthCalledWith(2, '/platform-accounts/platform-account/verify', {
      action: 'verify', verificationCode: verification.challengeCode,
    });
    expect(await within(dialog).findByRole('button', { name: 'Verifying…' })).toBeDisabled();

    get.mockImplementation(async (url) => apiResponse(url === '/sync/logs' ? [] : [
      { ...account, verificationStatus: 'verified' },
    ]));
    finishVerification(apiResponse({ account: { ...account, verificationStatus: 'verified' }, verified: true }));

    expect(await screen.findByText('Handle verified successfully.')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Sync now' })).toBeEnabled();
  });

  it.each([
    ['invalid code', { response: { status: 400, data: { error: { message: 'Incorrect verification code provided.' } } } }, 'Incorrect verification code provided.'],
    ['network failure', new Error('connection lost'), 'Verification failed. Try again.'],
  ])('keeps verification open and recoverable after %s', async (_name, error, message) => {
    const { user } = showAccounts([account]);
    const post = vi.spyOn(api, 'post')
      .mockResolvedValueOnce(apiResponse({ account, verification }))
      .mockRejectedValueOnce(error);

    await user.click(await screen.findByRole('button', { name: 'Begin ownership check' }));
    const verify = await screen.findByRole('button', { name: 'Verify profile' });
    expect(post).toHaveBeenNthCalledWith(1, '/platform-accounts/platform-account/verify', { action: 'initiate' });
    await user.click(verify);

    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(within(dialog).getByRole('button', { name: 'Get a new code' })).toBeEnabled();
    expect(screen.queryByText('Handle verified successfully.')).not.toBeInTheDocument();
  });
});
