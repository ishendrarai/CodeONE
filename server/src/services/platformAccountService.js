/**
 * src/services/platformAccountService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages linking and unlinking of competitive programming platform accounts.
 * Security: Enforces user_id ownership (IDOR protection) and duplicate-handle conflict checks.
 * Interaction: Invoked by platformAccountController; calls platform adapters via registry.
 */

const prisma = require('../config/database');
const adapterRegistry = require('./../integrations/adapters/registry');
const { logSecurityEvent } = require('./auditService');
const { ERROR_CODES } = require('../utils/constants');

<<<<<<< Updated upstream
const CHALLENGE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const ACCEPTED_VERDICTS = ['accepted', 'ACCEPTED', 'ok', 'OK', 'ac', 'AC'];

=======
>>>>>>> Stashed changes
const SAFE_ACCOUNT_SELECT = {
  id: true,
  userId: true,
  platformName: true,
  username: true,
  verificationStatus: true,
  verifiedAt: true,
  rating: true,
  rank: true,
  lastSynced: true,
  isActive: true,
  syncFrequency: true,
};

function createServiceError(message, statusCode, code, details) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  if (details) err.details = details;
  return err;
}

function toSafeAccount(record) {
  if (!record) return record;
  const { verificationTokenHash: _tokenHash, verificationExpiresAt: _exp, ...safeAccount } = record;
  return safeAccount;
}

<<<<<<< Updated upstream
function hashChallengeCode(challengeCode) {
  return crypto.createHash('sha256').update(challengeCode.trim()).digest('hex');
}

function generateChallengeCode() {
  // 24 hex chars (96-bit entropy) fits Codeforces Organization (<= 30 chars) and Name (<= 50 chars) limits
  return crypto.randomBytes(12).toString('hex');
}

function codesMatch(expectedHash, providedCode) {
  if (
    typeof expectedHash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(expectedHash) ||
    typeof providedCode !== 'string'
  ) {
    return false;
=======
function normalizePlatformHandle(adapter, platformName, username) {
  if (typeof adapter.normalizeHandle === 'function') {
    return adapter.normalizeHandle(username);
>>>>>>> Stashed changes
  }
  const normalized = typeof username === 'string' ? username.trim() : '';
  if (!normalized) {
    throw createServiceError(
      `Invalid handle provided for ${platformName}.`,
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  return normalized;
}

function mapUniqueConstraintError(err, platformName, username) {
  if (err && err.code === 'P2002') {
    const target = Array.isArray(err.meta?.target) ? err.meta.target.join(',') : String(err.meta?.target || '');
    if (target.includes('user_id') && target.includes('platform_name')) {
      return createServiceError(
        `You already have a ${platformName} account linked.`,
        409,
        ERROR_CODES.CONFLICT
      );
    }
    return createServiceError(
      `The ${platformName} handle '${username}' is already linked to another CodeONE account.`,
      409,
      ERROR_CODES.CONFLICT
    );
  }
  return err;
}

async function getLinkedAccounts(userId) {
  const accounts = await prisma.platformAccount.findMany({
    where: { userId },
    select: SAFE_ACCOUNT_SELECT,
    orderBy: { platformName: 'asc' },
  });

  if (!Array.isArray(accounts) || accounts.length === 0) {
    return accounts;
  }

  const accountIds = accounts.map((acc) => acc.id).filter(Boolean);
  const solvedKeysByAccount = new Map();

  if (accountIds.length > 0 && typeof prisma.submission?.findMany === 'function') {
    const acceptedSubmissions = await prisma.submission.findMany({
      where: {
        platformAccountId: { in: accountIds },
        verdict: { in: ACCEPTED_VERDICTS },
      },
      select: {
        platformAccountId: true,
        problemId: true,
        externalId: true,
      },
    });

    if (Array.isArray(acceptedSubmissions)) {
      for (const sub of acceptedSubmissions) {
        if (!sub?.platformAccountId) continue;
        if (!solvedKeysByAccount.has(sub.platformAccountId)) {
          solvedKeysByAccount.set(sub.platformAccountId, new Set());
        }
        solvedKeysByAccount
          .get(sub.platformAccountId)
          .add(sub.problemId || `ext:${sub.externalId}`);
      }
    }
  }

  return accounts.map((account) => ({
    ...account,
    solvedCount: solvedKeysByAccount.get(account.id)?.size || 0,
  }));
}

async function linkAccount(userId, platform, username) {
  const platformName = typeof platform === 'string' ? platform.trim().toLowerCase() : '';
  const adapter = adapterRegistry.getPlatformAdapter(platformName);
  const capabilities = adapter.capabilities();
  if (!capabilities.profile) {
    throw createServiceError(
      'This platform does not support account linking.',
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  const normalizedHandle = normalizePlatformHandle(adapter, platformName, username);

  // Prevent linking a second account for the same platform by the same user
  const existingForUser = await prisma.platformAccount.findFirst({
    where: { userId, platformName },
    select: { id: true, username: true },
  });

  if (existingForUser) {
    throw createServiceError(
      `You already have a ${platformName} account linked (${existingForUser.username}).`,
      409,
      ERROR_CODES.CONFLICT
    );
  }

  // Prevent linking a handle already linked by another user
  const existingOtherUser = await prisma.platformAccount.findFirst({
    where: {
      platformName,
      username: { equals: normalizedHandle, mode: 'insensitive' },
      NOT: { userId },
    },
    select: { id: true },
  });

  if (existingOtherUser) {
    throw createServiceError(
      `The ${platformName} handle '${normalizedHandle}' is already linked to another CodeONE account.`,
      409,
      ERROR_CODES.CONFLICT
    );
  }

<<<<<<< Updated upstream
  // Platforms without bio/profile challenge tokens (e.g., AtCoder, Codewars) verify public handle existence
  if (!capabilities.ownershipChallenge) {
    const profileSnapshot = await adapter.fetchProfile(normalizedHandle);
    const canonicalHandle =
      (typeof profileSnapshot?.canonicalHandle === 'string' && profileSnapshot.canonicalHandle.trim()) ||
      (typeof profileSnapshot?.handle === 'string' && profileSnapshot.handle.trim()) ||
      normalizedHandle;

    let createdAccount;
    try {
      createdAccount = await prisma.platformAccount.create({
        data: {
          userId,
          platformName,
          username: canonicalHandle,
          verificationStatus: 'verified',
          verifiedAt: new Date(),
          rating: profileSnapshot?.rating ?? null,
          rank: profileSnapshot?.rank ?? null,
          verificationTokenHash: null,
          verificationExpiresAt: null,
        },
        select: SAFE_ACCOUNT_SELECT,
      });
    } catch (err) {
      throw mapUniqueConstraintError(err, platformName, canonicalHandle);
    }

    const account = toSafeAccount(createdAccount);
    await logSecurityEvent({
      actorUserId: userId,
      actorRole: 'user',
      action: 'PLATFORM_ACCOUNT_VERIFIED',
      resourceType: 'platform_account',
      resourceId: account.id,
      status: 'success',
      metadata: {
        platformName,
        username: canonicalHandle,
        verificationMethod: 'public_handle_lookup',
      },
    });

    return {
      ...account,
      account,
      verified: true,
      verification: null,
    };
  }

  const challengeCode = generateChallengeCode();
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

=======
>>>>>>> Stashed changes
  let createdAccount;
  try {
    createdAccount = await prisma.platformAccount.create({
      data: {
        userId,
        platformName,
        username: normalizedHandle,
        verificationStatus: 'verified',
        verifiedAt: new Date(),
        verificationTokenHash: null,
        verificationExpiresAt: null,
      },
      select: SAFE_ACCOUNT_SELECT,
    });
  } catch (err) {
    throw mapUniqueConstraintError(err, platformName, normalizedHandle);
  }

  const account = toSafeAccount(createdAccount);

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'PLATFORM_ACCOUNT_LINKED',
    resourceType: 'platform_account',
    resourceId: account.id,
    status: 'success',
    metadata: { platformName, username: normalizedHandle },
  });

  return {
    ...account,
    account,
  };
}

async function unlinkAccount(userId, accountId) {
  const account = await prisma.platformAccount.findUnique({
    where: { id: accountId },
    select: { id: true, userId: true, platformName: true, username: true },
  });

  if (!account) {
    throw createServiceError('Platform account not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  if (account.userId !== userId) {
    await logSecurityEvent({
      actorUserId: userId,
      actorRole: 'user',
      action: 'PLATFORM_ACCOUNT_UNLINK_IDOR_BLOCKED',
      resourceType: 'platform_account',
      resourceId: accountId,
      status: 'denied',
    });
    throw createServiceError(
      'You do not have permission to unlink this platform account.',
      403,
      ERROR_CODES.AUTHORIZATION_ERROR
    );
  }

  await prisma.platformAccount.delete({
    where: { id: accountId },
  });

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'PLATFORM_ACCOUNT_UNLINKED',
    resourceType: 'platform_account',
    resourceId: accountId,
    status: 'success',
    metadata: { platformName: account.platformName, username: account.username },
  });

  return true;
}

module.exports = {
  getLinkedAccounts,
  linkAccount,
  unlinkAccount,
};
