/**
 * src/services/userService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages user profile retrieval, settings updates, and linked platform summaries.
 * Interaction: Invoked by userController; interacts with Prisma database (users, platform_accounts).
 */

const prisma = require('../config/database');
const { ERROR_CODES } = require('../utils/constants');
const { userProfileUpdateSchema } = require('../utils/validators');
const { verifyPassword } = require('../utils/password');
const { logSecurityEvent } = require('./auditService');

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  role: true,
  emailVerified: true,
  createdAt: true,
  lastLogin: true,
  settings: true,
  platformAccounts: {
    select: {
      id: true,
      platformName: true,
      username: true,
      verificationStatus: true,
      lastSynced: true,
      isActive: true,
    },
  },
};

function createServiceError(message, statusCode, code, details) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  if (details) err.details = details;
  return err;
}

function requestAuditMetadata(metadata = {}) {
  return {
    ipAddress: metadata.ipAddress || null,
    userAgent: metadata.userAgent || null,
  };
}

async function getUserProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: SAFE_USER_SELECT,
  });

  if (!user) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  return user;
}

async function updateUserSettings(userId, updateData, metadata = {}) {
  const { error, value } = userProfileUpdateSchema.validate(updateData, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    throw createServiceError(
      'Invalid profile update payload.',
      400,
      ERROR_CODES.VALIDATION_ERROR,
      error.details.map((d) => d.message)
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, settings: true },
  });

  if (!existing) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const data = {};
  if (value.name !== undefined) data.name = value.name;
  if (value.avatarUrl !== undefined) {
    data.avatarUrl = value.avatarUrl === '' ? null : value.avatarUrl;
  }
  if (value.settings !== undefined) {
    if (value.settings.username !== undefined) {
      const normalizedUsername = value.settings.username ? String(value.settings.username).trim().toLowerCase() : null;
      if (normalizedUsername) {
        const duplicate = await prisma.user.findFirst({
          where: {
            id: { not: userId },
            settings: { path: ['username'], equals: normalizedUsername },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw createServiceError('That username is already taken.', 409, ERROR_CODES.CONFLICT);
        }
      }
      value.settings.username = normalizedUsername;
    }

    const currentSettings =
      existing.settings && typeof existing.settings === 'object' && !Array.isArray(existing.settings)
        ? existing.settings
        : {};
    const updatedSettings = { ...currentSettings, ...value.settings };
    for (const section of ['privacy', 'notifications']) {
      if (value.settings[section] !== undefined) {
        const currentSection = currentSettings[section];
        updatedSettings[section] = {
          ...(currentSection && typeof currentSection === 'object' && !Array.isArray(currentSection)
            ? currentSection
            : {}),
          ...value.settings[section],
        };
      }
    }
    data.settings = updatedSettings;
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data,
    select: SAFE_USER_SELECT,
  });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'USER_SETTINGS_UPDATED',
    resourceType: 'user_settings',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
    metadata: {
      updatedFields: Object.keys(value),
      updatedSettings: value.settings ? Object.keys(value.settings) : [],
    },
  });
  return updatedUser;
}

async function getUserSessions(userId, currentClaims = {}) {
  const now = new Date();
  const sessions = await prisma.userSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: now } },
    select: {
      id: true,
      familyId: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      lastSeenAt: true,
      expiresAt: true,
      revokedAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  const currentSessionId = currentClaims.sessionId || currentClaims.sid;
  const currentFamilyId = currentClaims.familyId || currentClaims.fid;

  return sessions.map(({ familyId, ...session }) => ({
    ...session,
    isCurrent:
      session.id === currentSessionId ||
      Boolean(currentFamilyId && familyId === currentFamilyId),
  }));
}

async function revokeUserSession(userId, sessionId, metadata = {}) {
  const session = await prisma.userSession.findFirst({
    where: { id: sessionId, userId },
    select: { id: true },
  });
  if (!session) {
    throw createServiceError('Session not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const revokedAt = new Date();
  await prisma.$transaction([
    prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt },
    }),
    prisma.refreshToken.updateMany({
      where: { sessionId, userId, isRevoked: false },
      data: { isRevoked: true },
    }),
  ]);
  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'SESSION_REVOKED',
    resourceType: 'user_session',
    resourceId: sessionId,
    ...requestAuditMetadata(metadata),
  });
  return { id: sessionId, revokedAt };
}

async function revokeOtherUserSessions(userId, currentClaims = {}, metadata = {}) {
  const currentSessionId = currentClaims.sessionId || currentClaims.sid;
  if (!currentSessionId) {
    throw createServiceError('Current session could not be identified.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const revokedAt = new Date();
  const [sessions, refreshTokens] = await prisma.$transaction([
    prisma.userSession.updateMany({
      where: { userId, id: { not: currentSessionId }, revokedAt: null },
      data: { revokedAt },
    }),
    prisma.refreshToken.updateMany({
      where: { userId, sessionId: { not: currentSessionId }, isRevoked: false },
      data: { isRevoked: true },
    }),
  ]);
  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'ALL_OTHER_SESSIONS_REVOKED',
    resourceType: 'user_session',
    ...requestAuditMetadata(metadata),
    metadata: { revokedSessionCount: sessions.count, revokedRefreshTokenCount: refreshTokens.count },
  });
  return { revokedSessionCount: sessions.count };
}

async function getSecurityActivity(userId, page, limit) {
  const skip = (page - 1) * limit;
  const where = { userId };
  const [logs, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.auditLog.count({ where }),
  ]);
  return { logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

async function getUserExportData(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
      role: true,
      emailVerified: true,
      createdAt: true,
      lastLogin: true,
      settings: true,
      platformAccounts: {
        select: {
          id: true,
          platformName: true,
          username: true,
          verificationStatus: true,
          verifiedAt: true,
          rating: true,
          rank: true,
          lastSynced: true,
          isActive: true,
          syncFrequency: true,
        },
      },
      oauthAccounts: {
        select: { id: true, provider: true, providerUserId: true, createdAt: true },
      },
    },
  });
  if (!user) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const [userProblems, goals, contestReminders] = await Promise.all([
    prisma.userProblem.findMany({
      where: { userId },
      include: {
        problem: {
          select: { id: true, platform: true, problemId: true, title: true, url: true },
        },
      },
    }),
    prisma.goal.findMany({ where: { userId } }),
    prisma.contestReminder.findMany({
      where: { userId },
      include: {
        contest: {
          select: { id: true, platform: true, name: true, startTime: true, durationSeconds: true, url: true },
        },
      },
    }),
  ]);
  const coachConversations = await prisma.coachConversation.findMany({
    where: { userId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
    orderBy: { createdAt: 'asc' },
  });

  return {
    profile: user,
    linkedAccounts: { platforms: user.platformAccounts, oauth: user.oauthAccounts },
    userProblems,
    goals,
    contestReminders,
    coachConversations,
    exportedAt: new Date().toISOString(),
  };
}

async function deleteUserAccount(userId, { confirmText, password }) {
  if (confirmText !== 'DELETE') {
    throw createServiceError('Type DELETE to confirm account deletion.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!user) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }
  if (user.passwordHash && (!password || !(await verifyPassword(password, user.passwordHash)))) {
    throw createServiceError('Password confirmation failed.', 401, ERROR_CODES.AUTHENTICATION_ERROR);
  }

  await prisma.$transaction(async (tx) => {
    await tx.coachConversation.deleteMany({ where: { userId } });
    await tx.$queryRaw`SELECT set_config('codeone.audit_user_deletion', ${userId}, true)`;
    await tx.user.delete({ where: { id: userId } });
    await tx.auditLog.create({
      data: {
        userId: null,
        actorRole: 'anonymous',
        action: 'USER_ACCOUNT_DELETED',
        resourceType: 'user_account',
        resourceId: null,
        ipAddress: null,
        userAgent: null,
        status: 'success',
        metadata: { anonymized: true },
      },
    });
  });
}

function toCsv(data) {
  const rows = [['section', 'record']];
  for (const [section, value] of Object.entries(data)) {
    const records = Array.isArray(value) ? value : [value];
    for (const record of records) {
      rows.push([section, JSON.stringify(record)]);
    }
  }
  return rows
    .map((row) => row.map((field) => `"${String(field ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
}

module.exports = {
  getUserProfile,
  updateUserSettings,
  getUserSessions,
  revokeUserSession,
  revokeOtherUserSessions,
  getSecurityActivity,
  getUserExportData,
  deleteUserAccount,
  toCsv,
};
