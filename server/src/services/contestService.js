/**
 * src/services/contestService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages live contest calendar discovery from PostgreSQL + Codeforces API
 *                 and user contest participation records.
 * Interaction: Invoked by contestController and contestRefresh job.
 */

const prisma = require('../config/database');
const adapterRegistry = require('../integrations/adapters');

async function getUpcomingContests({ userId, platform, limit = 50 } = {}) {
  const now = new Date();
  const contests = await prisma.contest.findMany({
    where: {
      startTime: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
      ...(platform ? { platform: { equals: platform, mode: 'insensitive' } } : {}),
    },
    include: userId ? { reminders: { where: { userId }, select: { id: true } } } : undefined,
    orderBy: { startTime: 'asc' },
    take: Math.min(Math.max(Number(limit) || 50, 1), 100),
  });

  return contests
    .filter((contest) => contest.startTime.getTime() + contest.durationSeconds * 1000 > now.getTime())
    .map(({ reminders = [], ...contest }) => ({
      ...contest,
      isReminded: reminders.length > 0,
    }));
}

async function setContestReminder(userId, contestId, enabled) {
  return prisma.$transaction(async (transaction) => {
    const contest = await transaction.contest.findUnique({ where: { id: contestId } });
    if (!contest) {
      const error = new Error('Contest not found.');
      error.statusCode = 404;
      throw error;
    }

    if (enabled) {
      await transaction.contestReminder.upsert({
        where: { userId_contestId: { userId, contestId } },
        create: { userId, contestId },
        update: {},
      });

      const existingNotification = await transaction.notification.findFirst({
        where: { userId, contestId, type: 'contest_reminder' },
        select: { id: true },
      });
      if (!existingNotification) {
        await transaction.notification.create({
          data: {
            userId,
            contestId,
            type: 'contest_reminder',
            title: 'Contest reminder enabled',
            body: `You enabled an in-app reminder for ${contest.name}.`,
          },
        });
      }
    } else {
      await transaction.contestReminder.deleteMany({ where: { userId, contestId } });
      await transaction.notification.deleteMany({
        where: { userId, contestId, type: 'contest_reminder' },
      });
    }

    return { contestId, enabled };
  });
}

async function refreshContestCalendar() {
  const contests = await adapterRegistry.getAdapter('codeforces').fetchContests();
  const now = Date.now();
  const activeContests = contests.filter(
    (contest) =>
      contest.startTime instanceof Date &&
      contest.startTime.getTime() + contest.durationSeconds * 1000 > now,
  );

  for (const contest of activeContests) {
    await prisma.contest.upsert({
      where: {
        platform_externalId: {
          platform: contest.platform,
          externalId: contest.externalId,
        },
      },
      create: contest,
      update: {
        name: contest.name,
        startTime: contest.startTime,
        durationSeconds: contest.durationSeconds,
        url: contest.url,
        source: contest.source,
      },
    });
  }

  return { ingestedCount: activeContests.length };
}

async function getUserContestParticipations(userId) {
  return prisma.contestParticipation.findMany({
    where: { platformAccount: { userId } },
    include: {
      contest: true,
      platformAccount: { select: { platformName: true, username: true } },
    },
    orderBy: { contest: { startTime: 'desc' } },
  });
}

module.exports = {
  getUpcomingContests,
  setContestReminder,
  getUserContestParticipations,
  refreshContestCalendar,
};
