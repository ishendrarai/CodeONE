/**
 * src/services/weaknessDetectionService.js
 * Layer: Services / Domain Logic (AI Level 1)
 * Responsibility: Rule-based algorithmic topic weakness detection from real synced submissions.
 * Interaction: Invoked by analyticsController; queries problem_tags and submissions.
 */

const prisma = require('../config/database');

const MIN_SAMPLE_SIZE = 3;
const WEAKNESS_THRESHOLD_PERCENT = 50;

function isAccepted(verdict) {
  const v = String(verdict || '').toUpperCase();
  return v === 'OK' || v === 'AC' || v === 'ACCEPTED';
}

async function detectWeakTopics(userId) {
  const submissions = await prisma.submission.findMany({
    where: { platformAccount: { userId } },
    include: {
      problem: {
        include: {
          problemTags: {
            include: { tag: { select: { name: true } } },
          },
        },
      },
    },
  });

  const tagMap = new Map();
  for (const sub of submissions) {
    const tags = sub.problem?.problemTags?.map((pt) => pt.tag?.name).filter(Boolean) || [];
    for (const tag of tags) {
      const entry = tagMap.get(tag) || { topic: tag, attempts: 0, solvedIds: new Set() };
      entry.attempts += 1;
      if (isAccepted(sub.verdict) && sub.problemId) entry.solvedIds.add(sub.problemId);
      tagMap.set(tag, entry);
    }
  }

  return [...tagMap.values()]
    .filter((t) => t.attempts >= MIN_SAMPLE_SIZE)
    .map((t) => ({
      topic: t.topic,
      attempts: t.attempts,
      solved: t.solvedIds.size,
      accuracy: Math.round((t.solvedIds.size / t.attempts) * 100),
    }))
    .filter((t) => t.accuracy <= WEAKNESS_THRESHOLD_PERCENT)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 6);
}

async function getDailyRecommendations(userId) {
  const weakTopics = await detectWeakTopics(userId);
  if (weakTopics.length === 0) return [];

  const topicNames = weakTopics.map((t) => t.topic);
  return prisma.problem.findMany({
    where: {
      problemTags: { some: { tag: { name: { in: topicNames } } } },
    },
    take: 5,
    orderBy: { difficultyRating: 'asc' },
  });
}

module.exports = {
  detectWeakTopics,
  getDailyRecommendations,
};
