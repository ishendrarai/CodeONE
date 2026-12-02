/**
 * src/jobs/contestRefresh.js
 * Layer: Jobs / Asynchronous Schedulers
 * Responsibility: Scheduled 6-hour cron job fetching upcoming contest schedules
 *                 from approved sources (CLIST.by API v4 / Codeforces).
 * Interaction: Invokes contestService.refreshContestCalendar().
 */

const contestService = require('../services/contestService');

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
let refreshTimer;

function refreshAndLogFailures() {
  contestService.refreshContestCalendar().catch((err) => {
    console.error('[Scheduler] Contest calendar refresh failed:', err.message);
  });
}

function startContestRefreshJob() {
  console.log('[Scheduler] Contest refresh job initialized (every 6 hours).');
  if (refreshTimer) return refreshTimer;

  refreshAndLogFailures();
  refreshTimer = setInterval(refreshAndLogFailures, SIX_HOURS_MS);
  refreshTimer.unref();
  return refreshTimer;
}

module.exports = {
  startContestRefreshJob,
};

