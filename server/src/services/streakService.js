/**
 * src/services/streakService.js
 * Layer: Services / Domain Logic
 * Responsibility: Calculates timezone-aware global streaks and yearly contribution heatmaps
 *                 from accepted submissions and dated notebook solves.
 * Interaction: Invoked by analyticsController and analyticsService; utilizes dateHelpers.
 */

const prisma = require('../config/database');
const { createDateFormatter, diffInCalendarDays, isValidTimezone } = require('../utils/dateHelpers');

function isAcceptedVerdict(verdict) {
  const normalized = String(verdict || '').toUpperCase();
  return normalized === 'OK' || normalized === 'AC' || normalized === 'ACCEPTED';
}

async function getAcceptedDatesForUser(userId, formatDate, now) {
  const [submissions, solvedUserProblems] = await Promise.all([
    prisma.submission.findMany({
      where: {
        platformAccount: { userId },
      },
      select: {
        problemId: true,
        verdict: true,
        submittedAt: true,
      },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.userProblem?.findMany
      ? prisma.userProblem.findMany({
          where: { userId, status: 'solved' },
          select: { problemId: true, solvedAt: true },
        })
      : Promise.resolve([]),
  ]);

  const dailyCounts = new Map();
  const acceptedProblemIds = new Set();

  for (const sub of submissions) {
    if (!isAcceptedVerdict(sub.verdict) || !sub.submittedAt || new Date(sub.submittedAt) > now) continue;
    if (sub.problemId) acceptedProblemIds.add(sub.problemId);
    const dateKey = formatDate(sub.submittedAt);
    dailyCounts.set(dateKey, (dailyCounts.get(dateKey) || 0) + 1);
  }

  for (const up of solvedUserProblems || []) {
    if (up.problemId && acceptedProblemIds.has(up.problemId)) continue;
    const solvedDate = up.solvedAt;
    if (!solvedDate || new Date(solvedDate) > now) continue;
    const dateKey = formatDate(solvedDate);
    dailyCounts.set(dateKey, (dailyCounts.get(dateKey) || 0) + 1);
  }

  return dailyCounts;
}

function summarizeStreak(dailyCounts, today) {
  const sortedDates = [...dailyCounts.keys()].sort();
  if (sortedDates.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      recoveryUsed: false,
    };
  }

  let longestStreak = 1;
  let running = 1;
  for (let i = 1; i < sortedDates.length; i += 1) {
    const gap = diffInCalendarDays(sortedDates[i - 1], sortedDates[i]);
    if (gap === 1) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else if (gap > 1) {
      running = 1;
    }
  }

  const lastDate = sortedDates[sortedDates.length - 1];
  const daysSinceLast = diffInCalendarDays(lastDate, today);

  let currentStreak = 0;
  if (daysSinceLast <= 1) {
    currentStreak = 1;
    for (let i = sortedDates.length - 2; i >= 0; i -= 1) {
      const gap = diffInCalendarDays(sortedDates[i], sortedDates[i + 1]);
      if (gap === 1) {
        currentStreak += 1;
      } else {
        break;
      }
    }
  }

  return {
    currentStreak,
    longestStreak,
    recoveryUsed: false,
  };
}

function buildYearlyHeatmap(dailyCounts, year) {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  const result = [];

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const dateStr = d.toISOString().slice(0, 10);
    const count = dailyCounts.get(dateStr) || 0;
    const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
    result.push({ date: dateStr, count, level });
  }

  return result;
}

async function getStreakActivity(userId, timezone, now, fallbackTimezone) {
  if (timezone === undefined) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { settings: true } });
    timezone = user?.settings?.timezone;
  }
  const effectiveTimezone = timezone || fallbackTimezone;
  const resolvedTimezone = isValidTimezone(effectiveTimezone) ? effectiveTimezone : 'UTC';
  const formatDate = createDateFormatter(resolvedTimezone);
  const dailyCounts = await getAcceptedDatesForUser(userId, formatDate, now);
  return { timezone: resolvedTimezone, localDate: formatDate(now), dailyCounts };
}

async function calculateGlobalStreak(userId, timezone) {
  const { dailyCounts, localDate } = await getStreakActivity(userId, timezone, new Date());
  return summarizeStreak(dailyCounts, localDate);
}

async function getYearlyHeatmap(userId, year, timezone) {
  const { dailyCounts, localDate } = await getStreakActivity(userId, timezone, new Date());
  return buildYearlyHeatmap(dailyCounts, year ?? Number(localDate.slice(0, 4)));
}

async function getStreakSummary(userId, { year, timezone, fallbackTimezone, now = new Date() } = {}) {
  const activity = await getStreakActivity(userId, timezone, now, fallbackTimezone);
  return {
    ...summarizeStreak(activity.dailyCounts, activity.localDate),
    heatmap: buildYearlyHeatmap(activity.dailyCounts, year ?? Number(activity.localDate.slice(0, 4))),
    timezone: activity.timezone,
    localDate: activity.localDate,
  };
}

module.exports = {
  getStreakSummary,
  calculateGlobalStreak,
  getYearlyHeatmap,
};
