jest.mock('../../../src/config/database', () => ({
  $transaction: jest.fn(),
  coachConversation: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  coachMessage: {
    findMany: jest.fn(),
  },
  coachUsageLog: {
    create: jest.fn(),
  },
  userProblem: {
    findMany: jest.fn(),
  },
  problemTag: {
    findMany: jest.fn(),
  },
  submission: {
    findMany: jest.fn(),
  },
}));

jest.mock('../../../src/services/auditService', () => ({
  logSecurityEvent: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('axios', () => ({
  post: jest.fn(),
  isAxiosError: jest.fn(() => false),
}));

const prisma = require('../../../src/config/database');
const axios = require('axios');
const { logSecurityEvent } = require('../../../src/services/auditService');
const coachService = require('../../../src/services/coachService');

describe('coachService ownership and persistence', () => {
  const previousApiKey = process.env.ANTHROPIC_API_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.ANTHROPIC_API_KEY;
    prisma.coachConversation.findFirst.mockResolvedValue({
      id: 'conversation-id',
      userId: 'owner-id',
      title: 'Training Coach',
    });
    prisma.coachMessage.findMany.mockResolvedValue([]);
    prisma.userProblem.findMany.mockResolvedValue([
      { status: 'solved', attempts: 2, problem: { title: 'Problem A', difficulty: 'easy' } },
      { status: 'todo', attempts: 1, problem: { title: 'Problem B', difficulty: 'medium' } },
    ]);
    prisma.problemTag.findMany.mockResolvedValue([{ tag: { name: 'dp' } }]);
    prisma.submission.findMany.mockResolvedValue([{ verdict: 'OK' }]);
  });

  afterAll(() => {
    if (previousApiKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previousApiKey;
  });

  it('scopes every context query to the authenticated user', async () => {
    const context = await coachService.getUserCoachContext('owner-id');

    expect(prisma.userProblem.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'owner-id' },
    }));
    expect(prisma.problemTag.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        problem: {
          is: {
            userProblems: {
              some: { userId: 'owner-id', status: { in: ['in_progress', 'review_later', 'todo'] } },
            },
          },
        },
      },
    }));
    expect(prisma.submission.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { platformAccount: { is: { userId: 'owner-id' } } },
    }));
    expect(context).toEqual(expect.objectContaining({
      solvedCount: 1,
      weakTags: ['dp'],
      acceptedSubmissionCount: 1,
    }));
  });

  it('does not expose a conversation that is not owned by the caller', async () => {
    prisma.coachConversation.findFirst.mockResolvedValue(null);

    await expect(coachService.getConversation('caller-id', 'foreign-id'))
      .rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });

    expect(prisma.coachConversation.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'foreign-id', userId: 'caller-id' },
    }));
    expect(prisma.coachMessage.findMany).not.toHaveBeenCalled();
    expect(logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: 'caller-id',
      action: 'COACH_ACCESS_DENIED',
      status: 'denied',
    }));
  });

  it('persists user and assistant messages with grounded usage when no provider key is set', async () => {
    const tx = {
      coachConversation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      coachMessage: {
        create: jest.fn()
          .mockImplementationOnce(async ({ data }) => ({ id: 'user-message', ...data }))
          .mockImplementationOnce(async ({ data }) => ({ id: 'assistant-message', ...data })),
      },
      coachUsageLog: { create: jest.fn().mockResolvedValue({ id: 'usage-id' }) },
    };
    prisma.$transaction.mockImplementation(async (callback) => callback(tx));

    const result = await coachService.sendMessage('owner-id', 'conversation-id', 'Help me practice');

    expect(axios.post).not.toHaveBeenCalled();
    expect(prisma.coachMessage.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { conversationId: 'conversation-id', conversation: { is: { userId: 'owner-id' } } },
    }));
    expect(tx.coachConversation.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'conversation-id', userId: 'owner-id' },
    }));
    expect(tx.coachUsageLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'owner-id', status: 'success', totalTokens: expect.any(Number) }),
    }));
    expect(result.assistantMessage.content).toContain('dp');
    expect(result.usage.totalTokens).toBe(result.usage.promptTokens + result.usage.completionTokens);
  });

  it('uses the configured Anthropic Messages API and records provider token counts', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.ANTHROPIC_MODEL = 'test-model';
    axios.post.mockResolvedValue({
      data: {
        content: [{ type: 'text', text: 'Practice one dynamic programming problem.' }],
        usage: { input_tokens: 44, output_tokens: 13 },
      },
    });
    const tx = {
      coachConversation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      coachMessage: {
        create: jest.fn()
          .mockImplementationOnce(async ({ data }) => ({ id: 'user-message', ...data }))
          .mockImplementationOnce(async ({ data }) => ({ id: 'assistant-message', ...data })),
      },
      coachUsageLog: { create: jest.fn().mockResolvedValue({ id: 'usage-id' }) },
    };
    prisma.$transaction.mockImplementation(async (callback) => callback(tx));

    const result = await coachService.sendMessage('owner-id', 'conversation-id', 'Give me a plan');

    expect(axios.post).toHaveBeenCalledWith(
      'https://api.anthropic.com/v1/messages',
      expect.objectContaining({ model: 'test-model', max_tokens: 900 }),
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-api-key': 'test-key',
          'anthropic-version': '2023-06-01',
        }),
      })
    );
    expect(result.usage).toEqual(expect.objectContaining({
      promptTokens: 44,
      completionTokens: 13,
      totalTokens: 57,
    }));
  });
});
