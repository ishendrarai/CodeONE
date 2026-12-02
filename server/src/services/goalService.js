/**
 * src/services/goalService.js
 * Layer: Services / Domain Logic
 * Responsibility: Tracks daily, weekly, and monthly coding targets in PostgreSQL.
 * Interaction: Invoked by goalController and syncService.
 */

const prisma = require('../config/database');
const { ERROR_CODES } = require('../utils/constants');
const { goalUpdateSchema } = require('../utils/validators');
const AppError = require('../utils/appError');
const notificationService = require('./notificationService');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCEPTED_VERDICTS = ['accepted', 'ACCEPTED', 'ok', 'OK', 'ac', 'AC'];

function assertValidUuid(id, label = 'goalId') {
  if (!id || !UUID_REGEX.test(id)) {
    throw new AppError(`Invalid ${label} format.`, 400, ERROR_CODES.VALIDATION_ERROR);
  }
}

function toDayRange(startDate, endDate) {
  const start = new Date(startDate);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setUTCHours(23, 59, 59, 999);
  return { start, end };
}

function formatGoal(goal) {
  const progressPercent =
    goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
  return {
    ...goal,
    progressPercent,
    status: goal.current >= goal.target ? 'completed' : 'in_progress',
  };
}

async function calculateGoalProgress(userId, startDate, endDate) {
  const { start, end } = toDayRange(startDate, endDate);

  const [acceptedSubmissions, solvedUserProblems] = await Promise.all([
    prisma.submission.findMany({
      where: {
        platformAccount: { userId },
        verdict: { in: ACCEPTED_VERDICTS },
        submittedAt: { gte: start, lte: end },
      },
      select: { problemId: true, externalId: true },
    }),
    prisma.userProblem.findMany({
      where: {
        userId,
        status: 'solved',
        solvedAt: { gte: start, lte: end },
      },
      select: { problemId: true },
    }),
  ]);

  const solvedKeys = new Set();
  for (const sub of acceptedSubmissions) {
    solvedKeys.add(sub.problemId || `ext:${sub.externalId}`);
  }
  for (const up of solvedUserProblems) {
    if (up.problemId) solvedKeys.add(up.problemId);
  }

  return solvedKeys.size;
}

async function getGoals(userId, activeOnly = false) {
<<<<<<< Updated upstream
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const where = activeOnly
    ? { userId, endDate: { gte: todayStart } }
    : { userId };

  const goals = await prisma.goal.findMany({
    where,
    orderBy: [{ startDate: 'desc' }, { type: 'asc' }],
  });

  return goals.map(formatGoal);
}

async function createGoal(userId, goalData) {
  const startDate = new Date(goalData.startDate);
  const endDate = new Date(goalData.endDate);
  const initialProgress = await calculateGoalProgress(userId, startDate, endDate);

  const goal = await prisma.goal.create({
    data: {
      userId,
      type: goalData.type,
      target: Number(goalData.target),
      current: initialProgress,
      startDate,
      endDate,
    },
  });

  return formatGoal(goal);
}

async function updateGoal(userId, goalId, updates) {
  assertValidUuid(goalId, 'goalId');

  const { error, value } = goalUpdateSchema.validate(updates, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    throw new AppError(
      'Invalid goal update payload.',
      400,
      ERROR_CODES.VALIDATION_ERROR,
      error.details.map((d) => d.message)
    );
  }

  const existing = await prisma.goal.findUnique({ where: { id: goalId } });
  if (!existing) {
    throw new AppError('Goal not found.', 404, ERROR_CODES.NOT_FOUND);
  }
  if (existing.userId !== userId) {
    throw new AppError('Access denied.', 403, ERROR_CODES.AUTHORIZATION_ERROR);
  }

  const nextStart = value.startDate ? new Date(value.startDate) : existing.startDate;
  const nextEnd = value.endDate ? new Date(value.endDate) : existing.endDate;
  if (nextEnd < nextStart) {
    throw new AppError('endDate must be on or after startDate.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const updated = await prisma.goal.update({
    where: { id: goalId },
    data: {
      ...(value.type !== undefined ? { type: value.type } : {}),
      ...(value.target !== undefined ? { target: value.target } : {}),
      ...(value.current !== undefined ? { current: value.current } : {}),
      ...(value.startDate !== undefined ? { startDate: nextStart } : {}),
      ...(value.endDate !== undefined ? { endDate: nextEnd } : {}),
    },
  });

  return formatGoal(updated);
}

async function deleteGoal(userId, goalId) {
  assertValidUuid(goalId, 'goalId');

  const existing = await prisma.goal.findUnique({ where: { id: goalId } });
  if (!existing) {
    throw new AppError('Goal not found.', 404, ERROR_CODES.NOT_FOUND);
  }
  if (existing.userId !== userId) {
    throw new AppError('Access denied.', 403, ERROR_CODES.AUTHORIZATION_ERROR);
  }

=======
  return prisma.goal.findMany({
    where: {
      userId,
      ...(activeOnly ? { isCompleted: false } : {}),
    },
    orderBy: { createdAt: 'desc' },
  });
}

async function createGoal(userId, goalData = {}) {
  const now = new Date();
  const periodDays = goalData.type === 'daily' ? 1 : goalData.type === 'monthly' ? 30 : 7;
  const startDate = goalData.startDate ? new Date(goalData.startDate) : now;
  const endDate = goalData.endDate
    ? new Date(goalData.endDate)
    : new Date(startDate.getTime() + periodDays * 86400000);

  return prisma.goal.create({
    data: {
      userId,
      type: goalData.type || 'weekly',
      targetCount: Math.max(1, Number(goalData.targetCount || goalData.target || 5)),
      currentCount: Math.max(0, Number(goalData.currentCount || 0)),
      startDate,
      endDate,
      isCompleted: Boolean(goalData.isCompleted),
    },
  });
}

async function updateGoal(userId, goalId, updates = {}) {
  const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  if (!existing) return null;

  const nextCurrent =
    updates.currentCount !== undefined ? Number(updates.currentCount) : existing.currentCount;
  const nextTarget =
    updates.targetCount !== undefined ? Number(updates.targetCount) : existing.targetCount;

  return prisma.goal.update({
    where: { id: goalId },
    data: {
      ...(updates.type ? { type: updates.type } : {}),
      ...(updates.targetCount !== undefined ? { targetCount: nextTarget } : {}),
      ...(updates.currentCount !== undefined ? { currentCount: nextCurrent } : {}),
      isCompleted:
        updates.isCompleted !== undefined ? Boolean(updates.isCompleted) : nextCurrent >= nextTarget,
    },
  });
}

async function deleteGoal(userId, goalId) {
  const existing = await prisma.goal.findFirst({ where: { id: goalId, userId } });
  if (!existing) return false;
>>>>>>> Stashed changes
  await prisma.goal.delete({ where: { id: goalId } });
  return true;
}

async function evaluateGoalsOnActivity(userId) {
<<<<<<< Updated upstream
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const activeGoals = await prisma.goal.findMany({
    where: { userId, endDate: { gte: todayStart } },
  });

  const results = [];
  for (const goal of activeGoals) {
    const progress = await calculateGoalProgress(userId, goal.startDate, goal.endDate);
    if (progress !== goal.current) {
      const updated = await prisma.goal.update({
        where: { id: goal.id },
        data: { current: progress },
      });
      if (goal.current < goal.target && progress >= goal.target) {
        await notificationService
          .createNotification(
            userId,
            'goal_completed',
            'Coding Goal Completed!',
            `You reached your ${goal.type} target of ${goal.target} solved problems.`
          )
          .catch(() => {});
      }
      results.push(formatGoal(updated));
    } else {
      results.push(formatGoal(goal));
    }
  }

  return results;
=======
  return getGoals(userId, true);
>>>>>>> Stashed changes
}

module.exports = {
  getGoals,
  createGoal,
  updateGoal,
  deleteGoal,
  evaluateGoalsOnActivity,
};
