import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Coach from '../pages/Coach';

const coachApi = vi.hoisted(() => ({
  createCoachConversation: vi.fn(),
  getCoachApiError: vi.fn((_error, fallback) => fallback),
  getCoachConversation: vi.fn(),
  getCoachConversations: vi.fn(),
  sendCoachMessage: vi.fn(),
}));

vi.mock('../services/coachService', () => coachApi);
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-id' } }),
}));

describe('persisted AI Coach page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    coachApi.getCoachConversations.mockResolvedValue([{ id: 'conversation-id', title: 'Training Coach' }]);
    coachApi.getCoachConversation.mockResolvedValue({
      id: 'conversation-id',
      title: 'Training Coach',
      messages: [],
    });
    coachApi.sendCoachMessage.mockResolvedValue({
      userMessage: { id: 'user-message', role: 'user', content: 'Help me practice' },
      assistantMessage: { id: 'assistant-message', role: 'assistant', content: 'Try a focused practice set.' },
      context: { solvedCount: 3, weakTags: ['dp'], recentSubmissionCount: 4 },
    });
  });

  it('loads the user conversation and sends new messages through the API', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <Coach />
      </QueryClientProvider>,
    );

    const input = await screen.findByPlaceholderText(/Ask about your contest history/i);
    await waitFor(() => expect(input).toBeEnabled());
    await user.type(input, 'Help me practice');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(coachApi.sendCoachMessage).toHaveBeenCalledWith('conversation-id', 'Help me practice');
    expect(await screen.findByText('dp')).toBeVisible();
  });
});
