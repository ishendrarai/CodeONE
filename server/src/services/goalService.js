/**
 * src/services/goalService.js
 * Layer: Services / Domain Logic
 * Responsibility: Tracks daily, weekly, and monthly coding targets and evaluates completion
 *                 progress against synced accepted submissions and solved problems.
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

  await prisma.goal.delete({ where: { id: goalId } });
  return true;
}

async function evaluateGoalsOnActivity(userId) {
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const activeGoals = await prisma.goal.findMany({
    where: { userId, endDate: { gte: todayStart } },
  });

  const user = prisma.user?.findUnique
    ? await prisma.user.findUnique({ where: { id: userId }, select: { settings: true } })
    : null;
  const inAppGoalUpdatesEnabled = user?.settings?.notifications?.inAppGoalUpdates !== false;

  const results = [];
  for (const goal of activeGoals) {
    const progress = await calculateGoalProgress(userId, goal.startDate, goal.endDate);
    if (progress !== goal.current) {
      const updated = await prisma.goal.update({
        where: { id: goal.id },
        data: { current: progress },
      });
      if (inAppGoalUpdatesEnabled && goal.current < goal.target && progress >= goal.target) {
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
}

module.exports = {
  getGoals,
  createGoal,
  updateGoal,
  deleteGoal,
  evaluateGoalsOnActivity,
};
