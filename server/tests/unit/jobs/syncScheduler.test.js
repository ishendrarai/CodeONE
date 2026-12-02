/**
 * tests/unit/jobs/syncScheduler.test.js
 * Layer: Tests / Unit / Jobs
 * Responsibility: Verifies scheduled background sync filtering, error isolation,
 *                 overlap protection, and node-cron lifecycle management.
 */

jest.mock('../../../src/config/database', () => ({
  platformAccount: {
    findMany: jest.fn(),
  },
}));

jest.mock('../../../src/services/syncService', () => ({
  triggerAccountSync: jest.fn(),
  _activeSyncLocks: new Set(),
}));

const cron = require('node-cron');
const prisma = require('../../../src/config/database');
const syncService = require('../../../src/services/syncService');
const {
  startSyncScheduler,
  stopSyncScheduler,
  runScheduledSyncCycle,
  isAccountDueForSync,
} = require('../../../src/jobs/syncScheduler');

describe('syncScheduler (node-cron)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    syncService._activeSyncLocks.clear();
    stopSyncScheduler();
  });

  afterEach(() => {
    stopSyncScheduler();
    jest.restoreAllMocks();
  });

  test('isAccountDueForSync respects syncFrequency and null lastSynced', () => {
    const nowMs = Date.UTC(2026, 11, 2, 18, 0, 0);
    expect(isAccountDueForSync({ lastSynced: null, syncFrequency: 3600 }, nowMs)).toBe(true);
    expect(
      isAccountDueForSync(
        { lastSynced: new Date(nowMs - 30 * 60 * 1000), syncFrequency: 3600 },
        nowMs
      )
    ).toBe(false);
    expect(
      isAccountDueForSync(
        { lastSynced: new Date(nowMs - 61 * 60 * 1000), syncFrequency: 3600 },
        nowMs
      )
    ).toBe(true);
  });

  test('enqueues only due active verified accounts and isolates failures', async () => {
    const nowMs = Date.UTC(2026, 11, 2, 18, 0, 0);
    prisma.platformAccount.findMany.mockResolvedValue([
      {
        id: 'acc-due-cf',
        userId: 'user-1',
        platformName: 'codeforces',
        username: 'tourist',
        lastSynced: null,
        syncFrequency: 3600,
      },
      {
        id: 'acc-fresh',
        userId: 'user-1',
        platformName: 'atcoder',
        username: 'chokudai',
        lastSynced: new Date(nowMs - 10 * 60 * 1000),
        syncFrequency: 3600,
      },
      {
        id: 'acc-conflict',
        userId: 'user-2',
        platformName: 'atcoder',
        username: 'rng_58',
        lastSynced: new Date(nowMs - 7200 * 1000),
        syncFrequency: 3600,
      },
      {
        id: 'acc-error',
        userId: 'user-3',
        platformName: 'codewars',
        username: 'g964',
        lastSynced: null,
        syncFrequency: 3600,
      },
      {
        id: 'acc-ok-after-error',
        userId: 'user-4',
        platformName: 'codewars',
        username: 'user4',
        lastSynced: null,
        syncFrequency: 3600,
      },
    ]);

    syncService.triggerAccountSync
      .mockResolvedValueOnce({ syncLogId: 'log-1' })
      .mockRejectedValueOnce({ code: 'CONFLICT', message: 'Already running' })
      .mockRejectedValueOnce(new Error('Transient failure'))
      .mockResolvedValueOnce({ syncLogId: 'log-2' });

    jest.spyOn(console, 'error').mockImplementation(() => {});

    const summary = await runScheduledSyncCycle({ nowMs, interAccountDelayMs: 0 });

    expect(prisma.platformAccount.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true, verificationStatus: 'verified' },
      })
    );
    expect(summary).toEqual({
      scanned: 5,
      due: 4,
      enqueued: 2,
      skipped: 1,
      failed: 1,
    });
    expect(syncService.triggerAccountSync).toHaveBeenCalledTimes(4);
    expect(syncService.triggerAccountSync).toHaveBeenCalledWith('user-4', 'acc-ok-after-error');
  });

  test('skips accounts already in _activeSyncLocks', async () => {
    syncService._activeSyncLocks.add('acc-locked');
    prisma.platformAccount.findMany.mockResolvedValue([
      {
        id: 'acc-locked',
        userId: 'user-1',
        platformName: 'codeforces',
        username: 'tourist',
        lastSynced: null,
        syncFrequency: 3600,
      },
    ]);

    const summary = await runScheduledSyncCycle({ interAccountDelayMs: 0 });
    expect(summary).toEqual({
      scanned: 1,
      due: 1,
      enqueued: 0,
      skipped: 1,
      failed: 0,
    });
    expect(syncService.triggerAccountSync).not.toHaveBeenCalled();
  });

  test('startSyncScheduler schedules cron task and stopSyncScheduler stops it cleanly', () => {
    const stopMock = jest.fn();
    const scheduleSpy = jest.spyOn(cron, 'schedule').mockReturnValue({ stop: stopMock });

    const task = startSyncScheduler({ schedule: '*/30 * * * *' });
    expect(scheduleSpy).toHaveBeenCalledWith('*/30 * * * *', expect.any(Function));
    expect(task).toBeDefined();

    // Calling start again returns existing task without re-scheduling
    startSyncScheduler({ schedule: '*/30 * * * *' });
    expect(scheduleSpy).toHaveBeenCalledTimes(1);

    stopSyncScheduler();
    expect(stopMock).toHaveBeenCalledTimes(1);
  });
});
