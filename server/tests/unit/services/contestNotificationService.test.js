jest.mock('../../../src/config/database', () => ({
  contest: { findMany: jest.fn(), findUnique: jest.fn(), upsert: jest.fn() },
  contestReminder: { upsert: jest.fn(), deleteMany: jest.fn() },
  notification: {
    count: jest.fn(),
    create: jest.fn(),
    deleteMany: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
  $transaction: jest.fn(),
}));

jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock('../../../src/integrations/adapters', () => ({
  getAdapter: jest.fn(),
}));

const axios = require('axios');
const prisma = require('../../../src/config/database');
const adapterRegistry = require('../../../src/integrations/adapters');
const contestService = require('../../../src/services/contestService');
const notificationService = require('../../../src/services/notificationService');

describe('contest and notification services', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('ingests active contests from the official Codeforces adapter', async () => {
    const active = {
      externalId: '123',
      platform: 'codeforces',
      name: 'Codeforces Round',
      startTime: new Date(Date.now() + 60 * 60 * 1000),
      durationSeconds: 7200,
      url: 'https://codeforces.com/contest/123',
      source: 'codeforces',
    };
    adapterRegistry.getAdapter.mockImplementation((platform) => ({
      fetchContests: jest.fn().mockResolvedValue(
        platform === 'codeforces'
          ? [
              active,
              {
                ...active,
                externalId: 'old',
                startTime: new Date(Date.now() - 3 * 60 * 60 * 1000),
                durationSeconds: 60,
              },
            ]
          : [],
      ),
    }));
    axios.get.mockResolvedValue({ data: {} });
    axios.post.mockResolvedValue({ data: { data: {} } });
    prisma.contest.upsert.mockResolvedValue(active);

    await expect(contestService.refreshContestCalendar()).resolves.toEqual({ ingestedCount: 1 });
    expect(adapterRegistry.getAdapter).toHaveBeenCalledWith('codeforces');
    expect(prisma.contest.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { platform_externalId: { platform: 'codeforces', externalId: '123' } },
      }),
    );
  });

  it('creates a contest reminder and a caller-scoped notification in one transaction', async () => {
    const transaction = {
      contest: {
        findUnique: jest.fn().mockResolvedValue({ id: 'contest-1', name: 'Weekly Round' }),
      },
      contestReminder: { upsert: jest.fn().mockResolvedValue({}) },
      notification: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'notification-1' }),
        deleteMany: jest.fn(),
      },
    };
    prisma.$transaction.mockImplementation((callback) => callback(transaction));

    await expect(contestService.setContestReminder('user-1', 'contest-1', true)).resolves.toEqual({
      contestId: 'contest-1',
      enabled: true,
    });

    expect(transaction.contestReminder.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_contestId: { userId: 'user-1', contestId: 'contest-1' } },
      }),
    );
    expect(transaction.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        contestId: 'contest-1',
        type: 'contest_reminder',
      }),
    });
  });

  it('updates only the authenticated user notification when marking it read', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });

    await expect(notificationService.markAsRead('user-1', 'notification-1')).resolves.toBe(true);

    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: 'notification-1', userId: 'user-1', readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });

  it('marks all unread notifications for only the authenticated user', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 3 });

    await expect(notificationService.markAllAsRead('user-1')).resolves.toEqual({ updatedCount: 3 });
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });
});
