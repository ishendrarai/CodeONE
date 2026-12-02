/**
 * src/services/contestService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages live contest calendar discovery from PostgreSQL + Codeforces API
 *                 and user contest participation records.
 * Interaction: Invoked by contestController and contestRefresh job.
 */

const prisma = require('../config/database');
<<<<<<< Updated upstream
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
=======
const CodeforcesAdapter = require('../integrations/adapters/codeforcesAdapter');

async function fetchLiveCodeforcesContests() {
  const cfAdapter = new CodeforcesAdapter({ timeoutMs: 15000 });
  const contests = await cfAdapter.fetchContests();
  const nowMs = Date.now();
>>>>>>> Stashed changes

  const upcoming = contests
    .filter((c) => c.startTime && new Date(c.startTime).getTime() >= nowMs)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  const recent = contests
    .filter((c) => c.startTime && new Date(c.startTime).getTime() < nowMs)
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
    .slice(0, 20);

  return [...upcoming, ...recent]
    .map((contest) => {
      const startTime = new Date(contest.startTime);
      if (Number.isNaN(startTime.getTime())) return null;
      const externalId = String(contest.externalId || contest.id || '');
      if (!externalId) return null;
      return {
        platform: 'codeforces',
        externalId,
        name: String(contest.name || '').slice(0, 255),
        startTime,
        durationSeconds: Math.max(60, Number(contest.durationSeconds) || 7200),
        url: contest.url || `https://codeforces.com/contest/${externalId}`,
        source: 'codeforces',
      };
    })
    .filter(Boolean);
}

async function refreshContestCalendar() {
<<<<<<< Updated upstream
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
=======
  const rows = await fetchLiveCodeforcesContests();

  if (rows.length > 0) {
    await prisma.contest.createMany({
      data: rows,
      skipDuplicates: true,
    });
  }

  return { ingestedCount: rows.length, rows };
}

async function getUpcomingContests(filters = {}) {
  const where = {
    ...(filters.platform && filters.platform !== 'all' ? { platform: filters.platform } : {}),
    ...(filters.upcoming ? { startTime: { gte: new Date() } } : {}),
  };

  let contests = await prisma.contest.findMany({
    where,
    orderBy: { startTime: filters.upcoming ? 'asc' : 'desc' },
    take: filters.limit || 30,
  });

  const hasUpcoming = contests.some((c) => new Date(c.startTime).getTime() >= Date.now());
  if (contests.length === 0 || !hasUpcoming) {
    try {
      const { rows } = await refreshContestCalendar();
      contests = await prisma.contest.findMany({
        where,
        orderBy: { startTime: filters.upcoming ? 'asc' : 'desc' },
        take: filters.limit || 30,
      });
      if (contests.length === 0 && rows.length > 0) {
        contests = rows.slice(0, filters.limit || 30).map((r) => ({ ...r, id: r.externalId }));
      }
    } catch (err) {
      console.warn('[ContestService] Failed to refresh Codeforces contests:', err.message);
    }
  }

  const now = Date.now();
  return contests.map((c) => ({
    ...c,
    status: new Date(c.startTime).getTime() > now ? 'upcoming' : 'finished',
    durationMinutes: Math.max(1, Math.round((c.durationSeconds || 7200) / 60)),
  }));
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
>>>>>>> Stashed changes
}

module.exports = {
  getUpcomingContests,
  setContestReminder,
  getUserContestParticipations,
  refreshContestCalendar,
};
