/**
 * src/jobs/syncScheduler.js
 * Layer: Jobs / Asynchronous Schedulers
 * Responsibility: Scheduled hourly background job scanning active verified platform accounts
 *                 and queuing sync tasks respecting upstream platform rate limits.
 * Interaction: Invokes syncService.triggerAccountSync in rate-limit-safe sequential batches.
 */

const cron = require('node-cron');
const prisma = require('../config/database');
const syncService = require('../services/syncService');
const { ERROR_CODES } = require('../utils/constants');

const DEFAULT_CRON_SCHEDULE = '0 * * * *';
const DEFAULT_INTER_ACCOUNT_DELAY_MS = 2500;

let scheduledTask = null;
let isCycleRunning = false;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAccountDueForSync(account, nowMs, force = false) {
  if (force) return true;
  if (!account.lastSynced) return true;
  const lastSyncedMs = new Date(account.lastSynced).getTime();
  if (Number.isNaN(lastSyncedMs)) return true;
  const frequencySeconds =
    typeof account.syncFrequency === 'number' && account.syncFrequency > 0
      ? account.syncFrequency
      : 3600;
  return nowMs - lastSyncedMs >= frequencySeconds * 1000;
}

async function runScheduledSyncCycle(options = {}) {
  if (isCycleRunning) {
    return { scanned: 0, due: 0, enqueued: 0, skipped: 0, failed: 0, skippedCycle: true };
  }

  isCycleRunning = true;
  const delayMs = options.interAccountDelayMs ?? DEFAULT_INTER_ACCOUNT_DELAY_MS;
  const nowMs = options.nowMs ?? Date.now();
  const force = Boolean(options.force);

  const summary = { scanned: 0, due: 0, enqueued: 0, skipped: 0, failed: 0 };

  try {
    const accounts = await prisma.platformAccount.findMany({
      where: {
        isActive: true,
        verificationStatus: 'verified',
      },
      select: {
        id: true,
        userId: true,
        platformName: true,
        username: true,
        lastSynced: true,
        syncFrequency: true,
      },
      orderBy: { lastSynced: 'asc' },
    });

    summary.scanned = accounts.length;
    const dueAccounts = accounts.filter((acc) => isAccountDueForSync(acc, nowMs, force));
    summary.due = dueAccounts.length;

    for (let i = 0; i < dueAccounts.length; i += 1) {
      const account = dueAccounts[i];
      if (syncService._activeSyncLocks?.has(account.id)) {
        summary.skipped += 1;
        continue;
      }

      try {
        await syncService.triggerAccountSync(account.userId, account.id);
        summary.enqueued += 1;
      } catch (err) {
        if (err?.code === ERROR_CODES.CONFLICT) {
          summary.skipped += 1;
        } else {
          summary.failed += 1;
          console.error(
            `[Scheduler] Failed to enqueue sync for ${account.platformName}:${account.username}:`,
            err?.message || err
          );
        }
      }

      if (delayMs > 0 && i < dueAccounts.length - 1) {
        await sleep(delayMs);
      }
    }

    return summary;
  } finally {
    isCycleRunning = false;
  }
}

function startSyncScheduler(options = {}) {
  if (scheduledTask) {
    return scheduledTask;
  }

  const configured = options.schedule || process.env.SYNC_CRON_SCHEDULE || DEFAULT_CRON_SCHEDULE;
  const schedule = cron.validate(configured) ? configured : DEFAULT_CRON_SCHEDULE;

  scheduledTask = cron.schedule(schedule, () => {
    void runScheduledSyncCycle(options);
  });

  console.log(`[Scheduler] Platform sync scheduler initialized (${schedule}).`);
  return scheduledTask;
}

function stopSyncScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

module.exports = {
  startSyncScheduler,
  stopSyncScheduler,
  runScheduledSyncCycle,
  isAccountDueForSync,
};
