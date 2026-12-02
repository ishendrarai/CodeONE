/**
 * src/services/submissionService.js
 * Layer: Services / Domain Logic
 * Responsibility: Handles immutable submission history queries from PostgreSQL.
 * Interaction: Invoked by submissionController.
 */

const prisma = require('../config/database');

async function getSubmissions(userId, filters = {}, pagination = {}) {
  const page = Math.max(1, Number(pagination.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(pagination.limit) || 20));
  const skip = (page - 1) * limit;

  const where = {
    platformAccount: {
      userId,
      ...(filters.platform ? { platformName: filters.platform } : {}),
    },
    ...(filters.verdict ? { verdict: filters.verdict } : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.submission.findMany({
      where,
      skip,
      take: limit,
      orderBy: { submittedAt: 'desc' },
      include: {
        platformAccount: { select: { platformName: true, username: true } },
        problem: { select: { title: true, difficulty: true, difficultyRating: true, url: true } },
      },
    }),
    prisma.submission.count({ where }),
  ]);

  return {
    data: rows,
    meta: {
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    },
  };
}

async function recordBatchSubmissions() {
  return { count: 0 };
}

module.exports = {
  getSubmissions,
  recordBatchSubmissions,
};
