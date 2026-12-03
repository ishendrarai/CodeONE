/**
 * src/jobs/emailScheduler.js
 * Layer: Jobs / Asynchronous Schedulers
 * Responsibility: Scheduled non-blocking email dispatch for contest reminders (1h before start).
 * Interaction: Queries upcoming ContestReminder records and sends via emailService.
 */

const prisma = require('../config/database');
const emailService = require('../services/emailService');

const FIVE_MINUTES_MS = 5 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
let emailTimer = null;

async function processUpcomingContestReminders() {
  const now = new Date();
  const oneHourFromNow = new Date(now.getTime() + ONE_HOUR_MS);

  const reminders = await prisma.contestReminder.findMany({
    where: {
      contest: {
        startTime: {
          gt: now,
          lte: oneHourFromNow,
        },
      },
    },
    include: {
      user: { select: { id: true, name: true, email: true, settings: true } },
      contest: { select: { id: true, name: true, platform: true, startTime: true, url: true } },
    },
  });

  for (const reminder of reminders) {
    const emailEnabled = reminder.user?.settings?.notifications?.emailContestReminders !== false;
    if (!emailEnabled || !reminder.user?.email) {
      continue;
    }

    const alreadySent = await prisma.notification.findFirst({
      where: {
        userId: reminder.userId,
        contestId: reminder.contestId,
        type: 'contest_reminder_email',
      },
      select: { id: true },
    });
    if (alreadySent) {
      continue;
    }

    try {
      const result = await emailService.sendContestReminderEmail(reminder.user.email, {
        userName: reminder.user.name,
        contestName: reminder.contest.name,
        platform: reminder.contest.platform,
        startTime: reminder.contest.startTime,
        url: reminder.contest.url,
      });

      if (result?.delivered) {
        await prisma.notification.create({
          data: {
            userId: reminder.userId,
            contestId: reminder.contestId,
            type: 'contest_reminder_email',
            title: 'Contest reminder email sent',
            body: `Email reminder sent for ${reminder.contest.name}.`,
            isRead: true,
          },
        });
      }
    } catch (err) {
      console.error(`[EmailScheduler] Failed to send reminder to ${reminder.user.email}:`, err.message);
    }
  }
}

function runAndLogFailures() {
  processUpcomingContestReminders().catch((err) => {
    console.error('[EmailScheduler] Contest reminder check failed:', err.message);
  });
}

function startEmailScheduler() {
  console.log('[Scheduler] Email notification scheduler initialized (every 5 minutes).');
  if (emailTimer) return emailTimer;

  runAndLogFailures();
  emailTimer = setInterval(runAndLogFailures, FIVE_MINUTES_MS);
  emailTimer.unref();
  return emailTimer;
}

function stopEmailScheduler() {
  if (emailTimer) {
    clearInterval(emailTimer);
    emailTimer = null;
  }
}

module.exports = {
  startEmailScheduler,
  stopEmailScheduler,
  processUpcomingContestReminders,
};
