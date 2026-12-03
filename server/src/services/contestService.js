/**
 * src/services/contestService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages live contest calendar discovery from PostgreSQL + Codeforces API
 *                 and user contest participation records.
 * Interaction: Invoked by contestController and contestRefresh job.
 */

const axios = require('axios');
const prisma = require('../config/database');
const adapterRegistry = require('../integrations/adapters');
const googleCalendarService = require('./googleCalendarService');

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
      calendarUrl: googleCalendarService.buildGoogleCalendarUrl(contest),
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

      const [existingNotification, user] = await Promise.all([
        transaction.notification.findFirst({
          where: { userId, contestId, type: 'contest_reminder' },
          select: { id: true },
        }),
        transaction.user?.findUnique
          ? transaction.user.findUnique({ where: { id: userId }, select: { settings: true } })
          : Promise.resolve(null),
      ]);
      const inAppEnabled = user?.settings?.notifications?.inAppContestReminders !== false;
      if (!existingNotification && inAppEnabled) {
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

async function fetchCodeChefContests() {
  const { data } = await axios.get('https://www.codechef.com/api/list/contests/all', { timeout: 8000 });
  const raw = [...(data?.present_contests || []), ...(data?.future_contests || [])];
  return raw
    .filter((c) => c && c.contest_code && c.contest_start_date_iso)
    .map((c) => ({
      externalId: String(c.contest_code),
      platform: 'codechef',
      name: String(c.contest_name || c.contest_code),
      startTime: new Date(c.contest_start_date_iso),
      durationSeconds: (Number(c.contest_duration) || 0) * 60,
      url: `https://www.codechef.com/${encodeURIComponent(c.contest_code)}`,
      source: 'codechef_api',
    }));
}

async function fetchLeetCodeContests() {
  const { data } = await axios.post(
    'https://leetcode.com/graphql',
    { query: '{ topTwoContests { title titleSlug startTime duration } }' },
    { headers: { 'Content-Type': 'application/json' }, timeout: 8000 },
  );
  const raw = data?.data?.topTwoContests || [];
  return raw
    .filter((c) => c && c.titleSlug && typeof c.startTime === 'number')
    .map((c) => ({
      externalId: String(c.titleSlug),
      platform: 'leetcode',
      name: String(c.title || c.titleSlug),
      startTime: new Date(c.startTime * 1000),
      durationSeconds: Number(c.duration) || 5400,
      url: `https://leetcode.com/contest/${encodeURIComponent(c.titleSlug)}`,
      source: 'leetcode_graphql',
    }));
}

async function refreshContestCalendar() {
  const sources = [
    { name: 'codeforces', fetch: () => adapterRegistry.getAdapter('codeforces').fetchContests() },
    { name: 'atcoder', fetch: () => adapterRegistry.getAdapter('atcoder').fetchContests() },
    { name: 'codechef', fetch: fetchCodeChefContests },
    { name: 'leetcode', fetch: fetchLeetCodeContests },
  ];

  const results = await Promise.allSettled(sources.map((s) => s.fetch()));
  const contests = [];
  results.forEach((result, idx) => {
    if (result.status === 'fulfilled' && Array.isArray(result.value)) {
      contests.push(...result.value);
    } else if (result.status === 'rejected') {
      console.warn(`[ContestService] Failed to fetch ${sources[idx].name} contests:`, result.reason?.message || result.reason);
    }
  });

  const now = Date.now();
  const MAX_DURATION_SECONDS = 30 * 24 * 60 * 60; // Exclude permanent practice archives (>30 days)
  const activeContests = contests
    .filter(
      (contest) =>
        contest.startTime instanceof Date &&
        !Number.isNaN(contest.startTime.getTime()) &&
        contest.durationSeconds > 0 &&
        contest.durationSeconds <= MAX_DURATION_SECONDS &&
        contest.startTime.getTime() + contest.durationSeconds * 1000 > now,
    )
    .map((contest) => ({
      ...contest,
      durationSeconds: Math.min(Math.floor(contest.durationSeconds), 2147483647),
    }));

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

async function getContestCalendarLink(contestId) {
  const contest = await prisma.contest.findUnique({ where: { id: contestId } });
  if (!contest) {
    const error = new Error('Contest not found.');
    error.statusCode = 404;
    throw error;
  }
  return {
    contestId: contest.id,
    calendarUrl: googleCalendarService.buildGoogleCalendarUrl(contest),
    event: googleCalendarService.buildContestEventPayload(contest),
  };
}

async function syncContestToGoogleCalendar(contestId, accessToken) {
  const contest = await prisma.contest.findUnique({ where: { id: contestId } });
  if (!contest) {
    const error = new Error('Contest not found.');
    error.statusCode = 404;
    throw error;
  }
  return googleCalendarService.createGoogleCalendarEvent({ accessToken, contest });
}

module.exports = {
  getUpcomingContests,
  setContestReminder,
  getUserContestParticipations,
  refreshContestCalendar,
  getContestCalendarLink,
  syncContestToGoogleCalendar,
};
