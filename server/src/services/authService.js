/**
 * src/services/authService.js
 * Layer: Services / Domain Logic
 * Responsibility: Password and OAuth authentication, session issuance, and refresh-token rotation.
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const emailService = require('./emailService');
const { hashPassword, verifyPassword } = require('../utils/password');
const { verifyTotpCode } = require('../utils/totp');
const { consumeBackupCode } = require('../utils/backupCodes');
const {
  signAccessToken,
  generateRefreshToken,
  generateId,
  hashToken,
} = require('../utils/jwt');
const { logAuditEvent } = require('./auditService');

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;
const AUTH_TRANSACTION_OPTIONS = { maxWait: 10000, timeout: 15000 };

function authError(message, statusCode = 401, code = 'AUTHENTICATION_ERROR') {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.clearCookie = statusCode === 401;
  return error;
}

function audit(action, status, userId, metadata = {}) {
  const { ip, userAgent, metadata: details = {}, ...extra } = metadata;
  void logAuditEvent({
    userId,
    action,
    status,
    ipAddress: metadata.ipAddress || ip || null,
    userAgent: userAgent || null,
    metadata: { ...extra, ...details },
  });
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
    handle: user.settings?.handle || undefined,
  };
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function accessTokenFor(user, sessionId) {
  return signAccessToken({
    id: user.id,
    sub: user.id,
    email: user.email,
    role: user.role,
    sessionId,
    sid: sessionId,
  });
}

async function createSession(user, metadata = {}, transactionClient = null) {
  const sessionId = generateId();
  const familyId = generateId();
  const rawRefreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

  const persistSession = async (tx) => {
    await tx.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        familyId,
        ipAddress: metadata.ip || null,
        userAgent: metadata.userAgent || null,
        expiresAt,
        lastSeenAt: new Date(),
      },
    });
    await tx.refreshToken.create({
      data: {
        sessionId,
        userId: user.id,
        familyId,
        tokenHash: hashToken(rawRefreshToken),
        expiresAt,
      },
    });
  };
  if (transactionClient) {
    await persistSession(transactionClient);
  } else {
    await prisma.$transaction(persistSession, AUTH_TRANSACTION_OPTIONS);
  }

  return {
    user: publicUser(user),
    accessToken: accessTokenFor(user, sessionId),
    refreshToken: rawRefreshToken,
  };
}

async function register(userData, metadata = {}) {
  const email = normalizeEmail(userData.email);
  const passwordHash = await hashPassword(userData.password);

  try {
    const session = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: userData.name.trim(),
          email,
          passwordHash,
          role: 'USER',
          settings: {
            handle: userData.handle || userData.username || null,
            timezone: userData.timezone || 'UTC',
          },
        },
      });
      return createSession(user, metadata, tx);
    }, AUTH_TRANSACTION_OPTIONS);
    audit('SIGNUP', 'success', session.user.id, metadata);
    return session;
  } catch (err) {
    if (err.code === 'P2002') {
      const conflict = new Error('An account with this email already exists.');
      conflict.statusCode = 409;
      conflict.code = 'CONFLICT';
      throw conflict;
    }
    throw err;
  }
}

async function issueTwoFactorChallenge(user, metadata = {}) {
  const authenticatorEnabled = Boolean(
    user.settings?.authenticatorEnabled && user.settings?.authenticatorSecret
  );
  if (!authenticatorEnabled && user.settings?.twoFactorEnabled !== true) {
    return null;
  }

  const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw authError('Two-factor authentication is unavailable.', 503, 'SERVICE_UNAVAILABLE');
  }

  const [localPart, domain] = user.email.split('@');
  const maskedEmail = localPart.length > 2
    ? `${localPart.slice(0, 2)}***@${domain}`
    : `***@${domain}`;

  if (authenticatorEnabled) {
    const challengeToken = jwt.sign(
      { sub: user.id, purpose: 'totp_2fa' },
      secret,
      { expiresIn: '5m' }
    );
    audit('AUTHENTICATOR_CHALLENGE_SENT', 'success', user.id, metadata);
    return { requiresTwoFactor: true, method: 'authenticator', challengeToken, email: maskedEmail };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const challengeToken = jwt.sign(
    { sub: user.id, purpose: 'email_2fa', codeHash: hashToken(code) },
    secret,
    { expiresIn: '5m' }
  );
  await emailService.sendTwoFactorCodeEmail(user.email, { userName: user.name, code });
  audit('TWO_FACTOR_CHALLENGE_SENT', 'success', user.id, metadata);
  return { requiresTwoFactor: true, method: 'email', challengeToken, email: maskedEmail };
}

async function login(credentials, metadata = {}) {
  const identifier = normalizeEmail(credentials.email || credentials.username);
  const user = identifier.includes('@')
    ? await prisma.user.findUnique({ where: { email: identifier } })
    : await prisma.user.findFirst({
        where: { settings: { path: ['username'], equals: identifier } },
      });

  if (!user) {
    audit('LOGIN_FAILED', 'failure', null, { ...metadata, metadata: { reason: 'invalid_credentials' } });
    throw authError('Invalid email/username or password.');
  }

  const now = new Date();
  if (user.lockUntil && user.lockUntil > now) {
    const retryAfterSeconds = Math.ceil((user.lockUntil.getTime() - now.getTime()) / 1000);
    const error = authError('Account is temporarily locked. Try again later.', 423, 'ACCOUNT_LOCKED');
    error.retryAfterSeconds = retryAfterSeconds;
    error.details = { retryAfterSeconds };
    throw error;
  }

  const passwordValid = await verifyPassword(credentials.password, user.passwordHash);
  if (!passwordValid) {
    if (user.lockUntil && user.lockUntil <= now) {
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockUntil: null },
      });
    }
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: { increment: 1 } },
    });
    const failedLoginAttempts = updatedUser.failedLoginAttempts;
    const lockUntil = failedLoginAttempts >= 5 ? new Date(now.getTime() + LOCKOUT_MS) : null;
    if (lockUntil) {
      await prisma.user.update({ where: { id: user.id }, data: { lockUntil } });
    }
    audit('LOGIN_FAILED', 'failure', user.id, {
      ...metadata,
      metadata: { reason: 'invalid_credentials', failedLoginAttempts },
    });
    if (lockUntil) {
      if (failedLoginAttempts === 5) {
        audit('ACCOUNT_LOCKED', 'failure', user.id, {
          ...metadata,
          metadata: { lockUntil: lockUntil.toISOString() },
        });
      }
      const error = authError('Account is temporarily locked. Try again later.', 423, 'ACCOUNT_LOCKED');
      error.retryAfterSeconds = Math.ceil(LOCKOUT_MS / 1000);
      error.details = { retryAfterSeconds: error.retryAfterSeconds };
      throw error;
    }
    throw authError('Invalid email/username or password.');
  }

  const passwordHash =
    user.passwordHash && /^\$argon2id\$/.test(user.passwordHash)
      ? user.passwordHash
      : await hashPassword(credentials.password);

  const authenticatorEnabled = Boolean(
    user.settings?.authenticatorEnabled && user.settings?.authenticatorSecret
  );
  if (authenticatorEnabled || user.settings?.twoFactorEnabled === true) {
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, failedLoginAttempts: 0, lockUntil: null },
    });
    return issueTwoFactorChallenge(user, metadata);
  }

  const session = await prisma.$transaction(async (tx) => {
    const updatedUser = await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, failedLoginAttempts: 0, lockUntil: null, lastLogin: now },
    });
    return createSession(updatedUser, metadata, tx);
  }, AUTH_TRANSACTION_OPTIONS);
  audit('LOGIN_SUCCESS', 'success', user.id, metadata);
  return session;
}

async function verifyTwoFactorLogin({ challengeToken, code }, metadata = {}) {
  const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw authError('Two-factor authentication is unavailable.', 503, 'SERVICE_UNAVAILABLE');
  }

  let payload;
  try {
    payload = jwt.verify(String(challengeToken || ''), secret);
  } catch {
    throw authError('Verification session expired. Please sign in again.', 401, 'INVALID_CREDENTIALS');
  }

  if (!payload || !payload.sub) {
    throw authError('Invalid verification challenge.', 401, 'INVALID_CREDENTIALS');
  }

  let usedBackupCode = false;
  let updatedSettingsForBackup = null;

  const trimmedCode = String(code || '').trim();
  const isSixDigit = /^\d{6}$/.test(trimmedCode);

  if (payload.purpose === 'totp_2fa' && isSixDigit) {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, settings: true },
    });
    if (!user?.settings?.authenticatorEnabled || !verifyTotpCode(user.settings?.authenticatorSecret, trimmedCode)) {
      audit('AUTHENTICATOR_FAILED', 'failure', payload.sub, metadata);
      throw authError('Invalid authenticator code.', 401, 'INVALID_CREDENTIALS');
    }
  } else if (payload.purpose === 'email_2fa' && payload.codeHash && isSixDigit) {
    const submittedHash = hashToken(trimmedCode);
    const expectedBuf = Buffer.from(String(payload.codeHash), 'hex');
    const submittedBuf = Buffer.from(submittedHash, 'hex');
    if (expectedBuf.length !== submittedBuf.length || !crypto.timingSafeEqual(expectedBuf, submittedBuf)) {
      audit('TWO_FACTOR_FAILED', 'failure', payload.sub, metadata);
      throw authError('Invalid verification code.', 401, 'INVALID_CREDENTIALS');
    }
  } else if (payload.purpose === 'totp_2fa' || payload.purpose === 'email_2fa') {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, settings: true },
    });
    const { matched, remainingHashes } = consumeBackupCode(user?.settings?.twoFactorBackupCodes, trimmedCode);
    if (!matched) {
      audit('TWO_FACTOR_FAILED', 'failure', payload.sub, metadata);
      throw authError('Invalid verification or backup code.', 401, 'INVALID_CREDENTIALS');
    }
    usedBackupCode = true;
    updatedSettingsForBackup = {
      ...(user?.settings && typeof user.settings === 'object' ? user.settings : {}),
      twoFactorBackupCodes: remainingHashes,
    };
  } else {
    throw authError('Invalid verification challenge.', 401, 'INVALID_CREDENTIALS');
  }

  const session = await prisma.$transaction(async (tx) => {
    const updatedUser = await tx.user.update({
      where: { id: payload.sub },
      data: {
        lastLogin: new Date(),
        ...(updatedSettingsForBackup ? { settings: updatedSettingsForBackup } : {}),
      },
    });
    return createSession(updatedUser, metadata, tx);
  }, AUTH_TRANSACTION_OPTIONS);

  audit(usedBackupCode ? 'BACKUP_CODE_USED' : 'TWO_FACTOR_LOGIN', 'success', payload.sub, metadata);
  return session;
}

async function resendTwoFactorLogin({ challengeToken }, metadata = {}) {
  const secret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw authError('Two-factor authentication is unavailable.', 503, 'SERVICE_UNAVAILABLE');
  }

  let payload;
  try {
    payload = jwt.verify(String(challengeToken || ''), secret);
  } catch {
    throw authError('Verification session expired. Please sign in again.', 401, 'INVALID_CREDENTIALS');
  }

  if (!payload || payload.purpose !== 'email_2fa' || !payload.sub) {
    throw authError('Resend is only available for email verification.', 400, 'VALIDATION_ERROR');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, name: true, email: true },
  });
  if (!user) {
    throw authError('User not found.', 404, 'NOT_FOUND');
  }

  const [localPart, domain] = user.email.split('@');
  const maskedEmail = localPart.length > 2 ? `${localPart.slice(0, 2)}***@${domain}` : `***@${domain}`;
  const code = String(crypto.randomInt(100000, 1000000));
  const nextChallengeToken = jwt.sign(
    { sub: user.id, purpose: 'email_2fa', codeHash: hashToken(code) },
    secret,
    { expiresIn: '5m' }
  );
  await emailService.sendTwoFactorCodeEmail(user.email, { userName: user.name, code });
  audit('TWO_FACTOR_CHALLENGE_RESENT', 'success', user.id, metadata);
  return { requiresTwoFactor: true, method: 'email', challengeToken: nextChallengeToken, email: maskedEmail };
}

async function refreshSession(rawRefreshToken, metadata = {}) {
  if (!rawRefreshToken) throw authError('Refresh token is missing.');

  const token = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawRefreshToken) },
    include: { session: true, user: true },
  });
  if (!token) throw authError('Refresh token is invalid.');

  if (token.isRevoked) {
    await prisma.$transaction([
      prisma.refreshToken.updateMany({
        where: { familyId: token.familyId, isRevoked: false },
        data: { isRevoked: true },
      }),
      prisma.userSession.updateMany({
        where: { familyId: token.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    audit('TOKEN_REUSE_DETECTED', 'failure', token.userId, {
      ...metadata,
      metadata: { familyId: token.familyId },
    });
    throw authError('Refresh token reuse detected. Please sign in again.');
  }

  const now = new Date();
  if (token.expiresAt <= now || token.session.expiresAt <= now || token.session.revokedAt) {
    throw authError('Refresh token has expired or been revoked.');
  }

  const nextRawToken = generateRefreshToken();
  const nextTokenId = generateId();
  const nextExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
  const rotation = await prisma.$transaction(async (tx) => {
    const claimed = await tx.refreshToken.updateMany({
      where: { id: token.id, isRevoked: false, expiresAt: { gt: now } },
      data: { isRevoked: true },
    });
    if (claimed.count !== 1) {
      await tx.refreshToken.updateMany({
        where: { familyId: token.familyId, isRevoked: false },
        data: { isRevoked: true },
      });
      await tx.userSession.updateMany({
        where: { familyId: token.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      return { reused: true };
    }

    await tx.refreshToken.create({
      data: {
        id: nextTokenId,
        sessionId: token.sessionId,
        userId: token.userId,
        familyId: token.familyId,
        tokenHash: hashToken(nextRawToken),
        expiresAt: nextExpiresAt,
      },
    });
    await tx.refreshToken.update({
      where: { id: token.id },
      data: { replacedBy: nextTokenId },
    });
    await tx.userSession.update({
      where: { id: token.sessionId },
      data: { expiresAt: nextExpiresAt, lastSeenAt: now },
    });
    return { reused: false };
  }, AUTH_TRANSACTION_OPTIONS);

  if (rotation.reused) {
    audit('TOKEN_REUSE_DETECTED', 'failure', token.userId, {
      ...metadata,
      metadata: { familyId: token.familyId },
    });
    throw authError('Refresh token reuse detected. Please sign in again.');
  }

  audit('TOKEN_REFRESH', 'success', token.userId, metadata);
  return {
    accessToken: accessTokenFor(token.user, token.sessionId),
    refreshToken: nextRawToken,
  };
}

async function logout(rawRefreshToken, userId, sessionId, metadata = {}) {
  let familyId = null;
  let actorUserId = userId || null;
  if (rawRefreshToken) {
    const token = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
    });
    if (token && (!userId || token.userId === userId)) {
      familyId = token.familyId;
      actorUserId = token.userId;
    }
  }

  if (familyId) {
    await prisma.$transaction([
      prisma.refreshToken.updateMany({
        where: { familyId, isRevoked: false },
        data: { isRevoked: true },
      }),
      prisma.userSession.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  } else if (sessionId) {
    await prisma.$transaction([
      prisma.refreshToken.updateMany({
        where: { sessionId, session: { userId }, isRevoked: false },
        data: { isRevoked: true },
      }),
      prisma.userSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }
  audit('LOGOUT', 'success', actorUserId, metadata);
}

async function handleOAuthLogin(provider, profile, metadata = {}) {
  if (!profile.providerUserId || !profile.email || !profile.emailVerified) {
    const error = new Error('A verified email address is required to use this provider.');
    error.statusCode = 400;
    error.code = 'OAUTH_EMAIL_REQUIRED';
    throw error;
  }

  const email = normalizeEmail(profile.email);
  const outcome = await prisma.$transaction(async (tx) => {
    let account = await tx.oAuthAccount.findUnique({
      where: {
        provider_providerUserId: {
          provider,
          providerUserId: String(profile.providerUserId),
        },
      },
      include: { user: true },
    });

    let user;
    if (account) {
      user = account.user;
    } else {
      user = await tx.user.findUnique({ where: { email } });
      const providerField = provider === 'google' ? 'googleId' : 'githubId';
      if (!user) {
        user = await tx.user.create({
          data: {
            name: profile.name || email.split('@')[0],
            email,
            avatarUrl: profile.avatarUrl || null,
            emailVerified: true,
            role: 'USER',
            [providerField]: String(profile.providerUserId),
          },
        });
      } else {
        user = await tx.user.update({
          where: { id: user.id },
          data: {
            [providerField]: String(profile.providerUserId),
            emailVerified: true,
            ...(!user.name && profile.name ? { name: profile.name } : {}),
            ...(!user.avatarUrl && profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
          },
        });
      }

      await tx.oAuthAccount.create({
        data: {
          userId: user.id,
          provider,
          providerUserId: String(profile.providerUserId),
        },
      });
    }

    const requiresTwoFactor = Boolean(
      (user.settings?.authenticatorEnabled && user.settings?.authenticatorSecret) ||
      user.settings?.twoFactorEnabled === true
    );
    if (requiresTwoFactor) {
      user = await tx.user.update({
        where: { id: user.id },
        data: {
          ...(!user.name && profile.name ? { name: profile.name } : {}),
          ...(!user.avatarUrl && profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
        },
      });
      return { twoFactorUser: user };
    }

    user = await tx.user.update({
      where: { id: user.id },
      data: {
        lastLogin: new Date(),
        ...(!user.name && profile.name ? { name: profile.name } : {}),
        ...(!user.avatarUrl && profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
      },
    });
    const session = await createSession(user, metadata, tx);
    return { session };
  }, AUTH_TRANSACTION_OPTIONS);

  if (outcome.twoFactorUser) {
    return issueTwoFactorChallenge(outcome.twoFactorUser, {
      ...metadata,
      metadata: { provider },
    });
  }

  audit('OAUTH_LOGIN', 'success', outcome.session.user.id, {
    ...metadata,
    metadata: { provider },
  });
  return outcome.session;
}

async function requestPasswordReset(rawEmail, metadata = {}) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true },
  });

  let delivery = { delivered: false };
  let devResetUrl;
  if (user) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw authError('Password reset is unavailable because JWT_SECRET is not configured.', 503, 'SERVICE_UNAVAILABLE');
    }
    const resetToken = jwt.sign(
      { sub: user.id, purpose: 'password_reset' },
      secret,
      { expiresIn: '15m' }
    );
    const frontendBase = (process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
    const resetUrl = `${frontendBase}/reset-password?token=${encodeURIComponent(resetToken)}`;
    delivery = await emailService.sendPasswordResetEmail(user.email, resetUrl);
    if (!delivery.delivered && process.env.NODE_ENV !== 'production') {
      devResetUrl = resetUrl;
    }
    audit('PASSWORD_RESET_REQUESTED', 'success', user.id, {
      ...metadata,
      metadata: { delivered: delivery.delivered },
    });
  }

  return {
    message: 'If an account with that email exists, a password reset link has been sent.',
    delivered: delivery.delivered,
    ...(devResetUrl ? { devResetUrl } : {}),
  };
}

async function resetPassword(token, newPassword, metadata = {}) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw authError('Password reset is unavailable.', 503, 'SERVICE_UNAVAILABLE');
  }

  let payload;
  try {
    payload = jwt.verify(String(token || ''), secret);
  } catch {
    throw authError('Invalid or expired password reset token.', 400, 'VALIDATION_ERROR');
  }

  if (!payload || payload.purpose !== 'password_reset' || !payload.sub) {
    throw authError('Invalid password reset token.', 400, 'VALIDATION_ERROR');
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: payload.sub },
      data: { passwordHash, failedLoginAttempts: 0, lockUntil: null },
    });
    await tx.userSession.updateMany({
      where: { userId: payload.sub, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.refreshToken.updateMany({
      where: { userId: payload.sub, isRevoked: false },
      data: { isRevoked: true },
    });
  }, AUTH_TRANSACTION_OPTIONS);

  audit('PASSWORD_RESET_COMPLETED', 'success', payload.sub, metadata);
  return { message: 'Your password has been reset. Please sign in.' };
}

module.exports = {
  register,
  login,
  verifyTwoFactorLogin,
  resendTwoFactorLogin,
  refreshSession,
  logout,
  handleOAuthLogin,
  requestPasswordReset,
  resetPassword,
};
