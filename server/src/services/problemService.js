/**
 * src/services/problemService.js
 * Layer: Services / Domain Logic
 * Responsibility: Handles problem catalogue queries, multi-tag filtering,
 *                 and user problem state updates (status, notes, bookmarks).
 * Interaction: Invoked by problemController and userProblemController.
 */

const prisma = require('../config/database');
const { ERROR_CODES } = require('../utils/constants');
const AppError = require('../utils/appError');

<<<<<<< Updated upstream
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCEPTED_VERDICTS = ['accepted', 'ACCEPTED', 'ok', 'OK', 'ac', 'AC'];

function assertValidUuid(id, label = 'ID') {
  if (!id || !UUID_REGEX.test(id)) {
    throw new AppError(`Invalid ${label} format.`, 400, ERROR_CODES.VALIDATION_ERROR);
  }
}

function formatCatalogueProblem(problem, options = {}) {
  const userState = Array.isArray(problem.userProblems) ? problem.userProblems[0] : null;
  const tags = Array.isArray(problem.problemTags)
    ? problem.problemTags.map((pt) => pt.tag?.name).filter(Boolean)
    : [];

  const hasAcceptedSub = Array.isArray(problem.submissions) && problem.submissions.length > 0;
  const computedStatus = userState?.status || (hasAcceptedSub ? 'solved' : 'todo');

  return {
    id: problem.id,
    platform: problem.platform,
    problemId: problem.problemId,
    title: problem.title,
    difficulty: problem.difficulty || 'medium',
    rating: problem.difficultyRating,
    url: problem.url,
    acceptanceRate: problem.acceptanceRate != null ? Number(problem.acceptanceRate) : null,
    tags,
    status: computedStatus,
    isBookmarked: Boolean(userState?.isBookmarked),
    bookmarked: Boolean(userState?.isBookmarked),
    notes: userState?.notes || '',
    attempts: userState?.attempts || 0,
    solvedAt: userState?.solvedAt || null,
    isUpsolve: Boolean(options.isUpsolve),
    isRecommended: Boolean(options.isRecommended),
    recommendationReason: options.recommendationReason || null,
  };
}

async function searchCatalogue(userId, filters = {}, pagination = {}) {
=======
async function searchCatalogue(filters = {}, pagination = {}) {
>>>>>>> Stashed changes
  const page = Math.max(1, Number(pagination.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(pagination.limit) || 20));
  const skip = (page - 1) * limit;

<<<<<<< Updated upstream
  const andConditions = [];

  if (filters.platform && filters.platform !== 'all') {
    andConditions.push({ platform: String(filters.platform).toLowerCase() });
  }

  if (filters.difficulty && filters.difficulty !== 'all') {
    andConditions.push({ difficulty: String(filters.difficulty).toLowerCase() });
  }

  if (filters.tags) {
    const tagList = (Array.isArray(filters.tags) ? filters.tags : String(filters.tags).split(','))
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    for (const tagName of tagList) {
      andConditions.push({
        problemTags: {
          some: {
            tag: {
              name: { equals: tagName, mode: 'insensitive' },
            },
          },
        },
      });
    }
  }

  if (filters.search && String(filters.search).trim()) {
    const q = String(filters.search).trim();
    andConditions.push({
      OR: [
        { title: { contains: q, mode: 'insensitive' } },
        { problemId: { contains: q, mode: 'insensitive' } },
        {
          problemTags: {
            some: {
              tag: { name: { contains: q, mode: 'insensitive' } },
            },
          },
        },
      ],
    });
  }

  if (filters.bookmarked === 'true' || filters.bookmarked === true) {
    andConditions.push({
      userProblems: {
        some: {
          userId,
          isBookmarked: true,
        },
      },
    });
  }

  if (filters.status && filters.status !== 'all') {
    if (filters.status === 'todo') {
      andConditions.push({
        OR: [
          { userProblems: { none: { userId } } },
          { userProblems: { some: { userId, status: 'todo' } } },
        ],
      });
    } else {
      andConditions.push({
        userProblems: {
          some: {
            userId,
            status: String(filters.status),
          },
        },
      });
    }
  }

  if (filters.tab === 'upsolve') {
    andConditions.push({
      submissions: {
        some: {
          platformAccount: { userId },
        },
      },
    });
    andConditions.push({
      submissions: {
        none: {
          platformAccount: { userId },
          verdict: { in: ACCEPTED_VERDICTS },
        },
      },
    });
    andConditions.push({
      userProblems: {
        none: {
          userId,
          status: 'solved',
        },
      },
    });
  }

  if (filters.tab === 'recommended') {
    andConditions.push({
      submissions: {
        none: {
          platformAccount: { userId },
          verdict: { in: ACCEPTED_VERDICTS },
        },
      },
    });
    andConditions.push({
      userProblems: {
        none: {
          userId,
          status: 'solved',
        },
      },
    });

    const accounts = await prisma.platformAccount.findMany({
      where: { userId, isActive: true, rating: { not: null } },
      select: { rating: true },
    });
    const baseRating =
      accounts.length > 0 ? Math.max(...accounts.map((a) => a.rating || 1200)) : 1200;
    const minRating = Math.max(800, baseRating - 100);
    const maxRating = baseRating + 300;

    const rangedWhere = {
      AND: [
        ...andConditions,
        { difficultyRating: { gte: minRating, lte: maxRating } },
      ],
    };

    const rangedCount = await prisma.problem.count({ where: rangedWhere });
    const useRanged = rangedCount > 0;
    const finalWhere = useRanged
      ? rangedWhere
      : andConditions.length > 0
      ? { AND: andConditions }
      : {};

    const [problems, total] = await Promise.all([
      prisma.problem.findMany({
        where: finalWhere,
        skip,
        take: limit,
        orderBy: [{ difficultyRating: 'asc' }, { addedAt: 'desc' }],
        include: {
          problemTags: {
            include: { tag: true },
          },
          userProblems: {
            where: { userId },
            take: 1,
          },
          submissions: {
            where: {
              platformAccount: { userId },
              verdict: { in: ACCEPTED_VERDICTS },
            },
            select: { id: true },
            take: 1,
          },
        },
      }),
      useRanged ? rangedCount : prisma.problem.count({ where: finalWhere }),
    ]);

    const reason = useRanged
      ? `Matches your ${minRating}–${maxRating} target rating range`
      : 'Unsolved problem in your catalogue';

    return {
      data: problems.map((p) =>
        formatCatalogueProblem(p, { isRecommended: true, recommendationReason: reason })
      ),
      meta: {
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    };
  }

  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const [problems, total] = await Promise.all([
=======
  const where = {
    ...(filters.platform && filters.platform !== 'all' ? { platform: filters.platform } : {}),
    ...(filters.difficulty && filters.difficulty !== 'all' ? { difficulty: filters.difficulty } : {}),
    ...(filters.search
      ? {
          OR: [
            { title: { contains: filters.search, mode: 'insensitive' } },
            { problemId: { contains: filters.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  if (filters.tags) {
    const tagList = String(filters.tags)
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (tagList.length > 0) {
      where.AND = tagList.map((tagName) => ({
        problemTags: { some: { tag: { name: tagName } } },
      }));
    }
  }

  const [problems, total] = await prisma.$transaction([
>>>>>>> Stashed changes
    prisma.problem.findMany({
      where,
      skip,
      take: limit,
<<<<<<< Updated upstream
      orderBy: [{ addedAt: 'desc' }, { title: 'asc' }],
      include: {
        problemTags: {
          include: { tag: true },
        },
        userProblems: {
          where: { userId },
          take: 1,
        },
        submissions: {
          where: {
            platformAccount: { userId },
            verdict: { in: ACCEPTED_VERDICTS },
          },
          select: { id: true },
          take: 1,
=======
      orderBy: { addedAt: 'desc' },
      include: {
        problemTags: {
          include: { tag: { select: { name: true } } },
>>>>>>> Stashed changes
        },
      },
    }),
    prisma.problem.count({ where }),
  ]);

<<<<<<< Updated upstream
  const isUpsolveTab = filters.tab === 'upsolve';

  return {
    data: problems.map((p) => formatCatalogueProblem(p, { isUpsolve: isUpsolveTab })),
=======
  const data = problems.map((p) => ({
    id: p.id,
    platform: p.platform,
    problemId: p.problemId,
    title: p.title,
    difficulty: p.difficulty || 'medium',
    difficultyRating: p.difficultyRating,
    url: p.url,
    tags: p.problemTags.map((pt) => pt.tag.name),
  }));

  return {
    data,
>>>>>>> Stashed changes
    meta: {
      pagination: {
        page,
        limit,
        total,
<<<<<<< Updated upstream
        totalPages: Math.max(1, Math.ceil(total / limit)),
=======
        totalPages: Math.ceil(total / limit) || 0,
>>>>>>> Stashed changes
      },
    },
  };
}

async function getUserProblemState(userId, problemId) {
<<<<<<< Updated upstream
  assertValidUuid(problemId, 'problemId');

  const problem = await prisma.problem.findUnique({
    where: { id: problemId },
    select: { id: true },
  });

  if (!problem) {
    throw new AppError('Problem not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const record = await prisma.userProblem.findUnique({
    where: {
      userId_problemId: { userId, problemId },
    },
  });

  if (!record) {
    return {
      userId,
      problemId,
      status: 'todo',
      isBookmarked: false,
      attempts: 0,
      solvedAt: null,
      notes: '',
    };
  }

  return record;
}

async function updateUserProblemState(userId, problemId, updates = {}) {
  assertValidUuid(problemId, 'problemId');

  const problem = await prisma.problem.findUnique({
    where: { id: problemId },
    select: { id: true },
  });

  if (!problem) {
    throw new AppError('Problem not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const existing = await prisma.userProblem.findUnique({
    where: {
      userId_problemId: { userId, problemId },
    },
  });

  const nextStatus = updates.status ?? existing?.status ?? 'todo';
  let nextSolvedAt = existing?.solvedAt ?? null;
  if (updates.status !== undefined) {
    if (updates.status === 'solved') {
      nextSolvedAt = existing?.solvedAt || new Date();
    } else {
      nextSolvedAt = null;
    }
  }

  const updateData = {};
  if (updates.status !== undefined) {
    updateData.status = updates.status;
    updateData.solvedAt = nextSolvedAt;
  }
  if (updates.isBookmarked !== undefined) {
    updateData.isBookmarked = updates.isBookmarked;
  }
  if (updates.notes !== undefined) {
    updateData.notes = updates.notes;
  }

  const saved = await prisma.userProblem.upsert({
    where: {
      userId_problemId: { userId, problemId },
    },
    update: updateData,
    create: {
      userId,
      problemId,
      status: nextStatus,
      isBookmarked: updates.isBookmarked ?? false,
      notes: updates.notes ?? null,
      solvedAt: nextSolvedAt,
    },
  });

  if (updates.status !== undefined) {
    const goalService = require('./goalService');
    await goalService.evaluateGoalsOnActivity(userId).catch(() => {});
  }

  return saved;
=======
  return prisma.userProblem.findUnique({
    where: { userId_problemId: { userId, problemId } },
  });
}

async function updateUserProblemState(userId, problemId, updates = {}) {
  return prisma.userProblem.upsert({
    where: { userId_problemId: { userId, problemId } },
    update: {
      ...(updates.status ? { status: updates.status } : {}),
      ...(typeof updates.isBookmarked === 'boolean' ? { isBookmarked: updates.isBookmarked } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      ...(updates.status === 'solved' ? { solvedAt: new Date() } : {}),
    },
    create: {
      userId,
      problemId,
      status: updates.status || 'todo',
      isBookmarked: Boolean(updates.isBookmarked),
      notes: updates.notes || null,
      solvedAt: updates.status === 'solved' ? new Date() : null,
    },
  });
>>>>>>> Stashed changes
}

module.exports = {
  searchCatalogue,
  getUserProblemState,
  updateUserProblemState,
};
