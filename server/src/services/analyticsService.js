/**
 * src/services/analyticsService.js
 * Layer: Services / Domain Logic
 * Responsibility: Aggregates live dashboard summaries, platform breakdowns, topic mastery,
 *                 and rating trajectories from PostgreSQL.
 * Interaction: Invoked by analyticsController; queries submissions, platform_accounts, and rating_history.
 */

const prisma = require('../config/database');
const streakService = require('./streakService');

function isAccepted(verdict) {
  const v = String(verdict || '').toUpperCase();
  return v === 'OK' || v === 'AC' || v === 'ACCEPTED';
}

function getIsoWeekLabel(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `W${weekNo}`;
}

async function getDashboardSummary(userId, options = {}) {
  const [user, accounts, submissions, solvedUserProblems, ratingHistory, upcomingContests] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { settings: true },
    }),
    prisma.platformAccount.findMany({
      where: { userId },
      select: {
        id: true,
        platformName: true,
        username: true,
        rating: true,
        rank: true,
        lastSynced: true,
        isActive: true,
      },
      orderBy: { platformName: 'asc' },
    }),
    prisma.submission.findMany({
      where: { platformAccount: { userId } },
      include: {
        platformAccount: { select: { platformName: true } },
        problem: {
          include: {
            problemTags: {
              include: { tag: { select: { name: true } } },
            },
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.userProblem?.findMany
      ? prisma.userProblem.findMany({
          where: { userId },
          include: {
            problem: {
              include: {
                problemTags: {
                  include: { tag: { select: { name: true } } },
                },
              },
            },
          },
          orderBy: { solvedAt: 'desc' },
        })
      : Promise.resolve([]),
    prisma.ratingHistory.findMany({
      where: { platformAccount: { userId } },
      include: { platformAccount: { select: { platformName: true } } },
      orderBy: { recordedAt: 'asc' },
    }),
    prisma.contest.findMany({
      where: { startTime: { gte: new Date() } },
      orderBy: { startTime: 'asc' },
      take: 5,
    }),
  ]);

  const streak = await streakService.getStreakSummary(userId, {
    timezone: user?.settings?.timezone,
    fallbackTimezone: options.fallbackTimezone,
  });

  const solvedProblemIds = new Set();
  const difficultyBreakdown = { easy: 0, medium: 0, hard: 0 };
  const platformSolvedSets = new Map();
  const topicStatsMap = new Map();
  const verdictCounts = { ac: 0, wa: 0, tle: 0, other: 0 };
  const languageCounts = new Map();
  const weeklyMap = new Map();

  for (const sub of submissions) {
    const verdictUpper = String(sub.verdict || '').toUpperCase();
    const accepted = isAccepted(verdictUpper);
    if (accepted) verdictCounts.ac += 1;
    else if (verdictUpper.includes('WRONG')) verdictCounts.wa += 1;
    else if (verdictUpper.includes('TIME')) verdictCounts.tle += 1;
    else verdictCounts.other += 1;

    if (sub.language) {
      languageCounts.set(sub.language, (languageCounts.get(sub.language) || 0) + 1);
    }

    const platform = sub.platformAccount?.platformName || 'codeforces';
    if (!platformSolvedSets.has(platform)) platformSolvedSets.set(platform, new Set());

    if (accepted && sub.problemId) {
      if (!solvedProblemIds.has(sub.problemId)) {
        solvedProblemIds.add(sub.problemId);
        const diff = sub.problem?.difficulty;
        if (diff === 'easy') difficultyBreakdown.easy += 1;
        else if (diff === 'medium') difficultyBreakdown.medium += 1;
        else if (diff === 'hard') difficultyBreakdown.hard += 1;

        const weekLabel = getIsoWeekLabel(new Date(sub.submittedAt));
        weeklyMap.set(weekLabel, (weeklyMap.get(weekLabel) || 0) + 1);
      }
      platformSolvedSets.get(platform).add(sub.problemId);
    }

    const tags = sub.problem?.problemTags?.map((pt) => pt.tag?.name).filter(Boolean) || [];
    for (const tagName of tags) {
      const entry = topicStatsMap.get(tagName) || { topic: tagName, solvedIds: new Set(), attempts: 0 };
      entry.attempts += 1;
      if (accepted && sub.problemId) entry.solvedIds.add(sub.problemId);
      topicStatsMap.set(tagName, entry);
    }
  }

  const manualSolvedEntries = [];
  const statusCounts = { solved: solvedProblemIds.size, in_progress: 0, review_later: 0, todo: 0 };

  for (const up of solvedUserProblems || []) {
    if (up.status === 'todo') {
      statusCounts.todo += 1;
      continue;
    }
    if (up.status === 'in_progress') {
      statusCounts.in_progress += 1;
      continue;
    }
    if (up.status === 'review_later') {
      statusCounts.review_later += 1;
      continue;
    }
    if (up.status !== 'solved' || !up.problemId || solvedProblemIds.has(up.problemId)) continue;
    solvedProblemIds.add(up.problemId);
    statusCounts.solved += 1;
    verdictCounts.ac += 1;

    const diff = up.problem?.difficulty;
    if (diff === 'easy') difficultyBreakdown.easy += 1;
    else if (diff === 'medium') difficultyBreakdown.medium += 1;
    else if (diff === 'hard') difficultyBreakdown.hard += 1;

    const solvedAt = up.solvedAt || new Date();
    const weekLabel = getIsoWeekLabel(new Date(solvedAt));
    weeklyMap.set(weekLabel, (weeklyMap.get(weekLabel) || 0) + 1);

    const platform = up.problem?.platform || 'codeforces';
    if (!platformSolvedSets.has(platform)) platformSolvedSets.set(platform, new Set());
    platformSolvedSets.get(platform).add(up.problemId);

    const tags = up.problem?.problemTags?.map((pt) => pt.tag?.name).filter(Boolean) || [];
    for (const tagName of tags) {
      const entry = topicStatsMap.get(tagName) || { topic: tagName, solvedIds: new Set(), attempts: 0 };
      entry.attempts += 1;
      entry.solvedIds.add(up.problemId);
      topicStatsMap.set(tagName, entry);
    }

    manualSolvedEntries.push({
      id: `manual-${up.id}`,
      problemTitle: up.problem?.title || up.problem?.problemId || 'Solved problem',
      problemUrl: up.problem?.url || null,
      difficulty: up.problem?.difficulty || null,
      difficultyRating: up.problem?.difficultyRating || null,
      platform,
      verdict: 'ACCEPTED',
      language: null,
      submittedAt: solvedAt,
    });
  }

  const platformBreakdown = {};
  const accountsByPlatform = new Map(accounts.map((account) => [account.platformName, account]));
  const platforms = new Set([...accountsByPlatform.keys(), ...platformSolvedSets.keys()]);
  for (const platform of platforms) {
    const account = accountsByPlatform.get(platform);
    platformBreakdown[platform] = {
      id: account?.id ?? null,
      username: account?.username ?? null,
      rating: account?.rating ?? null,
      rank: account?.rank ?? null,
      lastSynced: account?.lastSynced ?? null,
      solvedCount: platformSolvedSets.get(platform)?.size || 0,
    };
  }

  const topicMastery = [...topicStatsMap.values()]
    .map((t) => ({
      topic: t.topic,
      solved: t.solvedIds.size,
      attempts: t.attempts,
      accuracy: t.attempts > 0 ? Math.round((t.solvedIds.size / t.attempts) * 100) : 0,
    }))
    .sort((a, b) => b.solved - a.solved)
    .slice(0, 12);

  const totalStatuses =
    statusCounts.solved + statusCounts.in_progress + statusCounts.review_later + statusCounts.todo;
  const problemStatusBreakdown = [
    { name: 'Solved', count: statusCounts.solved, color: '#16A34A' },
    { name: 'In Progress', count: statusCounts.in_progress, color: '#2563EB' },
    { name: 'Review Later', count: statusCounts.review_later, color: '#D97706' },
    { name: 'Todo', count: statusCounts.todo, color: '#8E8E93' },
  ].map((item) => ({
    ...item,
    percentage: totalStatuses > 0 ? Math.round((item.count / totalStatuses) * 100) : 0,
  }));

  const totalSubmissions = submissions.length + manualSolvedEntries.length;
  const verdictBreakdown = [
    { name: 'Accepted (AC)', count: verdictCounts.ac, color: '#16A34A' },
    { name: 'Wrong Answer (WA)', count: verdictCounts.wa, color: '#DC2626' },
    { name: 'Time Limit Exceeded (TLE)', count: verdictCounts.tle, color: '#D97706' },
    { name: 'Other', count: verdictCounts.other, color: '#8E8E93' },
  ].map((item) => ({
    ...item,
    percentage: totalSubmissions > 0 ? Math.round((item.count / totalSubmissions) * 100) : 0,
  }));

  const languagePalette = ['#0052FF', '#D97706', '#16A34A', '#7C3AED', '#64748B'];
  const languageBreakdown = [...languageCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count], idx) => ({
      name,
      count,
      percentage: totalSubmissions > 0 ? Math.round((count / totalSubmissions) * 100) : 0,
      color: languagePalette[idx % languagePalette.length],
    }));

  const weeklyVelocity = [...weeklyMap.entries()]
    .slice(0, 9)
    .reverse()
    .map(([week, solved]) => ({ week, solved }));

  const recentSubmissions = [
    ...submissions.slice(0, 10).map((sub) => ({
      id: sub.id,
      problemTitle: sub.problem?.title || sub.externalId,
      problemUrl: sub.problem?.url || null,
      difficulty: sub.problem?.difficulty || null,
      difficultyRating: sub.problem?.difficultyRating || null,
      platform: sub.platformAccount?.platformName || 'codeforces',
      verdict: sub.verdict,
      language: sub.language,
      submittedAt: sub.submittedAt,
    })),
    ...manualSolvedEntries.slice(0, 10),
  ]
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
    .slice(0, 10);

  return {
    totalSolved: solvedProblemIds.size,
    totalSubmissions,
    acceptedSubmissions: verdictCounts.ac,
    currentStreak: streak.currentStreak,
    longestStreak: streak.longestStreak,
    difficultyBreakdown,
    platformBreakdown,
    topicMastery,
    heatmap: streak.heatmap,
    timezone: streak.timezone,
    localDate: streak.localDate,
    ratingHistory: ratingHistory.map((r) => ({
      platform: r.platformAccount?.platformName || 'codeforces',
      oldRating: r.oldRating,
      newRating: r.newRating,
      recordedAt: r.recordedAt,
    })),
    recentSubmissions,
    upcomingContests,
    verdictBreakdown,
    problemStatusBreakdown,
    languageBreakdown,
    weeklyVelocity,
    sources: accounts.map((a) => ({
      id: a.id,
      platform: a.platformName,
      username: a.username,
      lastSynced: a.lastSynced,
    })),
  };
}

async function getPlatformAnalytics(userId, platform) {
  const account = await prisma.platformAccount.findFirst({
    where: { userId, platformName: platform },
    select: {
      id: true,
      platformName: true,
      username: true,
      rating: true,
      rank: true,
      lastSynced: true,
    },
  });
  if (!account) return null;

  const submissionCount = await prisma.submission.count({
    where: { platformAccountId: account.id },
  });

  return { ...account, submissionCount };
}

async function getRatingTrajectories(userId, platform = null) {
  const rows = await prisma.ratingHistory.findMany({
    where: {
      platformAccount: {
        userId,
        ...(platform ? { platformName: platform } : {}),
      },
    },
    include: { platformAccount: { select: { platformName: true } } },
    orderBy: { recordedAt: 'asc' },
  });

  return rows.map((r) => ({
    id: r.id,
    platform: r.platformAccount?.platformName || 'codeforces',
    oldRating: r.oldRating,
    newRating: r.newRating,
    recordedAt: r.recordedAt,
  }));
}

module.exports = {
  getDashboardSummary,
  getPlatformAnalytics,
  getRatingTrajectories,
};
