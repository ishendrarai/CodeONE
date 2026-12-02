jest.mock('../../../src/config/database', () => ({
  $transaction: jest.fn(),
  user: {
    findUnique: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  userSession: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    updateMany: jest.fn(),
  },
  refreshToken: {
    updateMany: jest.fn(),
  },
  userProblem: {
    findMany: jest.fn(),
  },
  goal: {
    findMany: jest.fn(),
  },
  contestReminder: {
    findMany: jest.fn(),
  },
  coachConversation: {
    findMany: jest.fn(),
  },
  auditLog: {
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
  },
}));

jest.mock('../../../src/services/auditService', () => ({
  logSecurityEvent: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../../src/utils/password', () => ({
  verifyPassword: jest.fn(),
}));

const prisma = require('../../../src/config/database');
const { verifyPassword } = require('../../../src/utils/password');
const { logSecurityEvent } = require('../../../src/services/auditService');
const {
  accountDeleteSchema,
  exportQuerySchema,
  userProfileUpdateSchema,
} = require('../../../src/utils/validators');
const userService = require('../../../src/services/userService');

describe('userService account privacy and security', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('validates nested privacy and notification controls and defaults exports to JSON', () => {
    expect(userProfileUpdateSchema.validate({
      settings: {
        privacy: { profileVisibility: 'private', showRatings: false },
        notifications: { emailWeeklyDigest: true },
      },
    }).error).toBeUndefined();
    expect(userProfileUpdateSchema.validate({
      settings: { privacy: { showRatings: 'yes' } },
    }).error).toBeDefined();
    expect(accountDeleteSchema.validate({ confirmText: 'DELETE' }).error).toBeUndefined();
    expect(accountDeleteSchema.validate({ confirmText: 'delete' }).error).toBeDefined();
    expect(exportQuerySchema.validate({}).value).toEqual({ format: 'json' });
  });

  it('deep-merges privacy and notification settings while preserving unrelated preferences', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-id',
      settings: {
        timezone: 'Asia/Kolkata',
        privacy: { profileVisibility: 'private', showRatings: true },
        notifications: { emailWeeklyDigest: true, inAppGoalUpdates: false },
      },
    });
    prisma.user.update.mockImplementation(async ({ data }) => ({ settings: data.settings }));

    await userService.updateUserSettings('user-id', {
      settings: {
        privacy: { showSolvedHistory: false },
        notifications: { inAppGoalUpdates: true },
      },
    });

    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        settings: {
          timezone: 'Asia/Kolkata',
          privacy: { profileVisibility: 'private', showRatings: true, showSolvedHistory: false },
          notifications: { emailWeeklyDigest: true, inAppGoalUpdates: true },
        },
      },
    }));
    expect(logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({
      action: 'USER_SETTINGS_UPDATED',
      actorUserId: 'user-id',
    }));
  });

  it('returns only active sessions and flags the session from auth claims', async () => {
    prisma.userSession.findMany.mockResolvedValue([
      { id: 'current-session', familyId: 'current-family', userAgent: 'Current browser' },
      { id: 'other-session', familyId: 'other-family', userAgent: 'Other browser' },
    ]);

    await expect(userService.getUserSessions('user-id', { sid: 'current-session' }))
      .resolves.toEqual([
        { id: 'current-session', userAgent: 'Current browser', isCurrent: true },
        { id: 'other-session', userAgent: 'Other browser', isCurrent: false },
      ]);
    expect(prisma.userSession.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: 'user-id', revokedAt: null, expiresAt: { gt: expect.any(Date) } }),
    }));
  });

  it('revokes an owned session and its refresh tokens, but not a session owned by someone else', async () => {
    prisma.userSession.findFirst.mockResolvedValue({ id: 'session-id' });
    prisma.userSession.updateMany.mockResolvedValue({ count: 1 });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });
    prisma.$transaction.mockResolvedValue([]);

    await userService.revokeUserSession('user-id', 'session-id');
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'session-id', userId: 'user-id', revokedAt: null },
    }));
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sessionId: 'session-id', userId: 'user-id', isRevoked: false },
    }));

    prisma.userSession.findFirst.mockResolvedValue(null);
    await expect(userService.revokeUserSession('user-id', 'foreign-session'))
      .rejects.toMatchObject({ statusCode: 404 });
  });

  it('exports user-owned data with secret fields excluded by the Prisma selection', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-id',
      name: 'Sample User',
      platformAccounts: [],
      oauthAccounts: [],
    });
    prisma.userProblem.findMany.mockResolvedValue([]);
    prisma.goal.findMany.mockResolvedValue([]);
    prisma.contestReminder.findMany.mockResolvedValue([]);
    prisma.coachConversation.findMany.mockResolvedValue([]);

    const data = await userService.getUserExportData('user-id');
    const userQuery = prisma.user.findUnique.mock.calls[0][0];
    expect(userQuery.select).not.toHaveProperty('passwordHash');
    expect(userQuery.select.platformAccounts.select).not.toHaveProperty('verificationTokenHash');
    expect(data).toEqual(expect.objectContaining({
      profile: expect.objectContaining({ id: 'user-id' }),
      userProblems: [],
      goals: [],
      contestReminders: [],
      coachConversations: [],
    }));
  });

  it('deletes the user and writes an anonymized audit event within one transaction', async () => {
    prisma.user.findUnique.mockResolvedValue({ passwordHash: 'stored-hash' });
    verifyPassword.mockResolvedValue(true);
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      coachConversation: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      user: { delete: jest.fn().mockResolvedValue({}) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    prisma.$transaction.mockImplementation(async (callback) => callback(tx));

    await userService.deleteUserAccount('user-id', {
      confirmText: 'DELETE',
      password: 'correct-password',
    });

    expect(verifyPassword).toHaveBeenCalledWith('correct-password', 'stored-hash');
    expect(tx.$queryRaw).toHaveBeenCalledWith(expect.any(Array), 'user-id');
    expect(tx.user.delete).toHaveBeenCalledWith({ where: { id: 'user-id' } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: null,
        action: 'USER_ACCOUNT_DELETED',
        metadata: { anonymized: true },
      }),
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });
});
