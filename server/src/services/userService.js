/**
 * src/services/userService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages user profile retrieval, settings updates, and linked platform summaries.
 * Interaction: Invoked by userController; interacts with Prisma database (users, platform_accounts).
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const { ERROR_CODES } = require('../utils/constants');
const { userProfileUpdateSchema } = require('../utils/validators');
const { hashPassword, verifyPassword } = require('../utils/password');
const { generateTotpSecret, buildOtpAuthUrl, verifyTotpCode } = require('../utils/totp');
const { generateBackupCodes, hashBackupCode } = require('../utils/backupCodes');
const emailService = require('./emailService');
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

function sanitizeUserSettings(user) {
  if (!user || !user.settings || typeof user.settings !== 'object' || Array.isArray(user.settings)) {
    return user;
  }
  const { authenticatorSecret: _removedSecret, twoFactorBackupCodes, ...safeSettings } = user.settings;
  if (Array.isArray(twoFactorBackupCodes)) {
    safeSettings.backupCodesRemaining = twoFactorBackupCodes.length;
  }
  return { ...user, settings: safeSettings };
}

function ensureBackupCodesForSettings(currentSettings) {
  if (Array.isArray(currentSettings.twoFactorBackupCodes) && currentSettings.twoFactorBackupCodes.length > 0) {
    return { nextBackupCodeHashes: currentSettings.twoFactorBackupCodes, generatedPlaintext: null };
  }
  const generatedPlaintext = generateBackupCodes(8);
  return {
    nextBackupCodeHashes: generatedPlaintext.map(hashBackupCode),
    generatedPlaintext,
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

  return sanitizeUserSettings(user);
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
  return sanitizeUserSettings(updatedUser);
}

async function setupAuthenticator(userId) {
  const secretKey = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secretKey) {
    throw createServiceError('Authenticator setup is unavailable.', 503, ERROR_CODES.SERVICE_UNAVAILABLE || 'SERVICE_UNAVAILABLE');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const secret = generateTotpSecret();
  const otpauthUrl = buildOtpAuthUrl({ email: user.email, secret, issuer: 'CodeONE' });
  const setupToken = jwt.sign(
    { sub: user.id, purpose: 'totp_setup', secret },
    secretKey,
    { expiresIn: '10m' }
  );

  return { secret, otpauthUrl, setupToken };
}

async function verifyAndEnableAuthenticator(userId, { setupToken, code }, metadata = {}) {
  const secretKey = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secretKey) {
    throw createServiceError('Authenticator setup is unavailable.', 503, ERROR_CODES.SERVICE_UNAVAILABLE || 'SERVICE_UNAVAILABLE');
  }

  let payload;
  try {
    payload = jwt.verify(String(setupToken || ''), secretKey);
  } catch {
    throw createServiceError('Setup session expired. Please generate a new QR code.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  if (!payload || payload.purpose !== 'totp_setup' || payload.sub !== userId || !payload.secret) {
    throw createServiceError('Invalid authenticator setup token.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  if (!verifyTotpCode(payload.secret, code)) {
    throw createServiceError('Invalid 6-digit authenticator code.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { settings: true },
  });
  const currentSettings =
    existing?.settings && typeof existing.settings === 'object' && !Array.isArray(existing.settings)
      ? existing.settings
      : {};

  const { nextBackupCodeHashes, generatedPlaintext } = ensureBackupCodesForSettings(currentSettings);

  await prisma.user.update({
    where: { id: userId },
    data: {
      settings: {
        ...currentSettings,
        authenticatorEnabled: true,
        authenticatorSecret: payload.secret,
        twoFactorBackupCodes: nextBackupCodeHashes,
      },
    },
  });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'AUTHENTICATOR_ENABLED',
    resourceType: 'user_settings',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
  });

  return {
    authenticatorEnabled: true,
    ...(generatedPlaintext ? { backupCodes: generatedPlaintext } : {}),
  };
}

async function disableAuthenticator(userId, metadata = {}) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { settings: true },
  });
  if (!existing) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const currentSettings =
    existing.settings && typeof existing.settings === 'object' && !Array.isArray(existing.settings)
      ? existing.settings
      : {};

  const { authenticatorSecret: _removed, ...restSettings } = currentSettings;
  await prisma.user.update({
    where: { id: userId },
    data: {
      settings: {
        ...restSettings,
        authenticatorEnabled: false,
      },
    },
  });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'AUTHENTICATOR_DISABLED',
    resourceType: 'user_settings',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
  });

  return { authenticatorEnabled: false };
}

async function requestEmailTwoFactorChallenge(userId, { action }, metadata = {}) {
  const secretKey = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secretKey) {
    throw createServiceError('Two-factor authentication is unavailable.', 503, ERROR_CODES.SERVICE_UNAVAILABLE || 'SERVICE_UNAVAILABLE');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, settings: true },
  });
  if (!user) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const currentlyEnabled = Boolean(user.settings?.twoFactorEnabled);
  if (action === 'enable' && currentlyEnabled) {
    throw createServiceError('Email two-factor authentication is already enabled.', 400, ERROR_CODES.VALIDATION_ERROR);
  }
  if (action === 'disable' && !currentlyEnabled) {
    throw createServiceError('Email two-factor authentication is already disabled.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');
  const challengeToken = jwt.sign(
    { sub: user.id, purpose: 'email_2fa_toggle', action, codeHash },
    secretKey,
    { expiresIn: '5m' }
  );

  await emailService.sendTwoFactorCodeEmail(user.email, { userName: user.name, code });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'EMAIL_2FA_CHALLENGE_SENT',
    resourceType: 'user_settings',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
    metadata: { requestedAction: action },
  });

  const [localPart, domain] = user.email.split('@');
  const maskedEmail = localPart.length > 2 ? `${localPart.slice(0, 2)}***@${domain}` : `***@${domain}`;
  return { challengeToken, email: maskedEmail, action };
}

async function verifyEmailTwoFactorToggle(userId, { challengeToken, code }, metadata = {}) {
  const secretKey = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secretKey) {
    throw createServiceError('Two-factor authentication is unavailable.', 503, ERROR_CODES.SERVICE_UNAVAILABLE || 'SERVICE_UNAVAILABLE');
  }

  let payload;
  try {
    payload = jwt.verify(String(challengeToken || ''), secretKey);
  } catch {
    throw createServiceError('Verification code expired. Please request a new code.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  if (
    !payload ||
    payload.purpose !== 'email_2fa_toggle' ||
    payload.sub !== userId ||
    !['enable', 'disable'].includes(payload.action) ||
    !payload.codeHash
  ) {
    throw createServiceError('Invalid verification challenge.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const submittedHash = crypto.createHash('sha256').update(String(code || '').trim()).digest('hex');
  const expectedBuf = Buffer.from(String(payload.codeHash), 'hex');
  const submittedBuf = Buffer.from(submittedHash, 'hex');
  if (expectedBuf.length !== submittedBuf.length || !crypto.timingSafeEqual(expectedBuf, submittedBuf)) {
    throw createServiceError('Invalid 6-digit verification code.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { settings: true },
  });
  const currentSettings =
    existing?.settings && typeof existing.settings === 'object' && !Array.isArray(existing.settings)
      ? existing.settings
      : {};
  const enabled = payload.action === 'enable';
  let generatedPlaintext = null;
  let nextBackupCodes = currentSettings.twoFactorBackupCodes;
  if (enabled) {
    const ensured = ensureBackupCodesForSettings(currentSettings);
    nextBackupCodes = ensured.nextBackupCodeHashes;
    generatedPlaintext = ensured.generatedPlaintext;
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      settings: {
        ...currentSettings,
        twoFactorEnabled: enabled,
        ...(enabled ? { twoFactorBackupCodes: nextBackupCodes } : {}),
      },
    },
  });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: enabled ? 'EMAIL_2FA_ENABLED' : 'EMAIL_2FA_DISABLED',
    resourceType: 'user_settings',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
  });

  return {
    twoFactorEnabled: enabled,
    ...(generatedPlaintext ? { backupCodes: generatedPlaintext } : {}),
  };
}

async function regenerateBackupCodes(userId, metadata = {}) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { settings: true },
  });
  if (!existing) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }
  const currentSettings =
    existing.settings && typeof existing.settings === 'object' && !Array.isArray(existing.settings)
      ? existing.settings
      : {};
  if (!currentSettings.twoFactorEnabled && !currentSettings.authenticatorEnabled) {
    throw createServiceError(
      'Enable Email 2FA or Google Authenticator before generating backup codes.',
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const backupCodes = generateBackupCodes(8);
  await prisma.user.update({
    where: { id: userId },
    data: {
      settings: {
        ...currentSettings,
        twoFactorBackupCodes: backupCodes.map(hashBackupCode),
      },
    },
  });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'BACKUP_CODES_REGENERATED',
    resourceType: 'user_settings',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
  });

  return { backupCodes };
}

async function requestPasswordChangeEmailCode(userId, metadata = {}) {
  const secretKey = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secretKey) {
    throw createServiceError('Password reset is unavailable.', 503, ERROR_CODES.SERVICE_UNAVAILABLE || 'SERVICE_UNAVAILABLE');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true },
  });
  if (!user) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');
  const challengeToken = jwt.sign(
    { sub: user.id, purpose: 'password_change_email', codeHash },
    secretKey,
    { expiresIn: '5m' }
  );

  await emailService.sendTwoFactorCodeEmail(user.email, { userName: user.name, code });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'PASSWORD_CHANGE_CODE_SENT',
    resourceType: 'user_credentials',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
  });

  const [localPart, domain] = user.email.split('@');
  const maskedEmail = localPart.length > 2 ? `${localPart.slice(0, 2)}***@${domain}` : `***@${domain}`;
  return { challengeToken, email: maskedEmail };
}

async function changePassword(userId, { method, currentPassword, challengeToken, code, newPassword }, metadata = {}) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) {
    throw createServiceError('User not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  if (method === 'old_password') {
    if (!user.passwordHash) {
      throw createServiceError(
        'No password is set on this account. Use email verification to set a password.',
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    const valid = await verifyPassword(String(currentPassword || ''), user.passwordHash);
    if (!valid) {
      await logSecurityEvent({
        actorUserId: userId,
        actorRole: 'user',
        action: 'PASSWORD_CHANGE_FAILED',
        resourceType: 'user_credentials',
        resourceId: userId,
        status: 'failure',
        ...requestAuditMetadata(metadata),
        metadata: { method },
      });
      throw createServiceError('Current password is incorrect.', 401, ERROR_CODES.INVALID_CREDENTIALS);
    }
  } else if (method === 'email_code') {
    const secretKey = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
    if (!secretKey) {
      throw createServiceError('Password reset is unavailable.', 503, ERROR_CODES.SERVICE_UNAVAILABLE || 'SERVICE_UNAVAILABLE');
    }
    let payload;
    try {
      payload = jwt.verify(String(challengeToken || ''), secretKey);
    } catch {
      throw createServiceError('Verification code expired. Please request a new code.', 400, ERROR_CODES.VALIDATION_ERROR);
    }
    if (!payload || payload.purpose !== 'password_change_email' || payload.sub !== userId || !payload.codeHash) {
      throw createServiceError('Invalid verification challenge.', 400, ERROR_CODES.VALIDATION_ERROR);
    }
    const submittedHash = crypto.createHash('sha256').update(String(code || '').trim()).digest('hex');
    const expectedBuf = Buffer.from(String(payload.codeHash), 'hex');
    const submittedBuf = Buffer.from(submittedHash, 'hex');
    if (expectedBuf.length !== submittedBuf.length || !crypto.timingSafeEqual(expectedBuf, submittedBuf)) {
      throw createServiceError('Invalid 6-digit verification code.', 400, ERROR_CODES.VALIDATION_ERROR);
    }
  } else {
    throw createServiceError('Invalid password reset method.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  if (user.passwordHash && (await verifyPassword(newPassword, user.passwordHash))) {
    throw createServiceError('New password must be different from your current password.', 400, ERROR_CODES.VALIDATION_ERROR);
  }

  const nextHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: nextHash, failedLoginAttempts: 0, lockUntil: null },
  });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'PASSWORD_CHANGED',
    resourceType: 'user_credentials',
    resourceId: userId,
    ...requestAuditMetadata(metadata),
    metadata: { method },
  });

  return { updated: true };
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
    profile: sanitizeUserSettings(user),
    linkedAccounts: { platforms: user.platformAccounts, oauth: user.oauthAccounts },
    userProblems,
    goals,
    contestReminders,
    coachConversations,
    summary: {
      exportVersion: '1.0',
      counts: {
        platforms: user.platformAccounts?.length || 0,
        oauthProviders: user.oauthAccounts?.length || 0,
        problems: userProblems.length,
        solvedProblems: userProblems.filter((p) => p.status === 'solved').length,
        goals: goals.length,
        contestReminders: contestReminders.length,
        coachConversations: coachConversations.length,
      },
    },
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

function csvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatIso(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

function toCsv(data = {}) {
  const rows = [
    ['Section', 'Item', 'Platform / Category', 'Status / Value', 'Details', 'Timestamp', 'URL'],
  ];

  const profile = data.profile;
  if (profile) {
    const settings = profile.settings && typeof profile.settings === 'object' ? profile.settings : {};
    rows.push([
      'Profile',
      profile.name || '',
      settings.username ? `@${settings.username}` : 'No username',
      profile.emailVerified ? 'Verified' : 'Unverified',
      `Email: ${profile.email || ''} | Role: ${profile.role || 'USER'} | Timezone: ${settings.timezone || 'UTC'} | Email 2FA: ${settings.twoFactorEnabled ? 'Enabled' : 'Disabled'}`,
      formatIso(profile.createdAt),
      '',
    ]);
  }

  for (const acc of data.linkedAccounts?.platforms || []) {
    rows.push([
      'Platform Account',
      acc.username ? `@${acc.username}` : '',
      acc.platformName || '',
      acc.verificationStatus || (acc.isActive ? 'Active' : 'Inactive'),
      `Rating: ${acc.rating ?? 'N/A'} | Rank: ${acc.rank || 'N/A'}`,
      formatIso(acc.lastSynced),
      '',
    ]);
  }

  for (const oauth of data.linkedAccounts?.oauth || []) {
    rows.push([
      'OAuth Provider',
      oauth.provider || '',
      'Authentication',
      'Connected',
      `Provider ID: ${oauth.providerUserId || ''}`,
      formatIso(oauth.createdAt),
      '',
    ]);
  }

  for (const up of data.userProblems || []) {
    rows.push([
      'Problem',
      up.problem?.title || up.problem?.problemId || up.problemId || '',
      up.problem?.platform || '',
      up.status || 'todo',
      `Bookmarked: ${up.isBookmarked ? 'Yes' : 'No'} | Attempts: ${up.attempts ?? 0}${up.notes ? ` | Notes: ${up.notes}` : ''}`,
      formatIso(up.solvedAt),
      up.problem?.url || '',
    ]);
  }

  for (const goal of data.goals || []) {
    rows.push([
      'Goal',
      `${goal.type || 'goal'} target`,
      'Goals',
      `${goal.current ?? 0} / ${goal.target ?? 0}`,
      `Window: ${formatIso(goal.startDate)} to ${formatIso(goal.endDate)}`,
      formatIso(goal.createdAt),
      '',
    ]);
  }

  for (const rem of data.contestReminders || []) {
    rows.push([
      'Contest Reminder',
      rem.contest?.name || rem.contestId || '',
      rem.contest?.platform || '',
      'Reminder Enabled',
      `Starts: ${formatIso(rem.contest?.startTime)}`,
      formatIso(rem.createdAt),
      rem.contest?.url || '',
    ]);
  }

  for (const conv of data.coachConversations || []) {
    const msgCount = Array.isArray(conv.messages) ? conv.messages.length : 0;
    rows.push([
      'AI Coach',
      conv.title || 'Coach Conversation',
      'AI Coach',
      `${msgCount} messages`,
      '',
      formatIso(conv.updatedAt || conv.createdAt),
      '',
    ]);
  }

  rows.push([
    'Export Metadata',
    'CodeONE Data Export',
    'v1.0',
    'Completed',
    '',
    formatIso(data.exportedAt),
    '',
  ]);

  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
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
  setupAuthenticator,
  verifyAndEnableAuthenticator,
  disableAuthenticator,
  requestEmailTwoFactorChallenge,
  verifyEmailTwoFactorToggle,
  regenerateBackupCodes,
  requestPasswordChangeEmailCode,
  changePassword,
};
