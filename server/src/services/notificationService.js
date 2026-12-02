/**
 * src/services/notificationService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages in-app notifications (contest reminders, streak alerts, goal milestones)
 *                 and tracks read status via read_at timestamps.
 * Interaction: Invoked by notificationController, goalService, and contestRefresh job.
 */

const prisma = require('../config/database');

async function getNotifications(userId, options = {}) {
  const page = Math.max(Number(options.page) || 1, 1);
  const limit = Math.min(Math.max(Number(options.limit) || 20, 1), 100);
  const where = {
    userId,
    ...(options.unreadOnly ? { readAt: null } : {}),
  };
  const [notifications, unreadCount, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.notification.count({ where }),
  ]);
  return { notifications, unreadCount, total };
}

async function createNotification(userId, type, title, body) {
  return prisma.notification.create({ data: { userId, type, title, body } });
}

async function markAsRead(userId, notificationId) {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (result.count === 0) {
    const notification = await prisma.notification.findFirst({
      where: { id: notificationId, userId },
      select: { id: true },
    });
    if (!notification) {
      const error = new Error('Notification not found.');
      error.statusCode = 404;
      throw error;
    }
  }
  return true;
}

async function markAllAsRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { updatedCount: result.count };
}

module.exports = {
  getNotifications,
  createNotification,
  markAsRead,
  markAllAsRead,
};

