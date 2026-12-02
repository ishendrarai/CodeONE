/**
 * src/services/platformAccountService.js
 * Layer: Services / Domain Logic
 * Responsibility: Manages linking, zero-credential handle ownership verification,
 *                 and unlinking of competitive programming platform accounts.
 * Security: Enforces user_id ownership (IDOR protection), PostgreSQL-backed one-time challenges,
 *           expiration, reuse prevention, canonical handle persistence, and zero external credential storage.
 * Interaction: Invoked by platformAccountController; calls platform adapters via registry.
 */

const crypto = require('crypto');
const prisma = require('../config/database');
const adapterRegistry = require('./../integrations/adapters/registry');
const { logSecurityEvent } = require('./auditService');
const { ERROR_CODES } = require('../utils/constants');

const CHALLENGE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const ACCEPTED_VERDICTS = ['accepted', 'ACCEPTED', 'ok', 'OK', 'ac', 'AC'];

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

const ACCOUNT_WITH_CHALLENGE_SELECT = {
  ...SAFE_ACCOUNT_SELECT,
  verificationTokenHash: true,
  verificationExpiresAt: true,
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
  }
  const expected = Buffer.from(expectedHash, 'hex');
  const provided = Buffer.from(hashChallengeCode(providedCode), 'hex');
  return crypto.timingSafeEqual(expected, provided);
}

function buildVerificationInstructions(platformName, handle, challengeCode, expiresAt) {
  const fieldHint =
    platformName === 'codeforces'
      ? 'First Name, Last Name, or Organization field in your Codeforces Profile Settings'
      : `public profile bio/name on ${platformName}`;

  return {
    challengeCode,
    expiresAt: expiresAt.toISOString(),
    instructions: `Place '${challengeCode}' in your ${fieldHint} for handle '${handle}', then confirm verification within 15 minutes. Never share passwords or cookies.`,
  };
}

function normalizePlatformHandle(adapter, platformName, rawHandle) {
  const trimmed =
    typeof adapter.normalizeHandle === 'function' ? adapter.normalizeHandle(rawHandle) : rawHandle.trim();
  if (platformName === 'codeforces') {
    if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(trimmed)) {
      throw createServiceError(
        'Invalid Codeforces handle format. Handles must be 3-24 characters (letters, numbers, _, -, .).',
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    return trimmed.toLowerCase();
  }
  return trimmed;
}

function mapUniqueConstraintError(err, platformName, username) {
  if (err && err.code === 'P2002') {
    const target = Array.isArray(err.meta?.target)
      ? err.meta.target.join(',')
      : String(err.meta?.target || '');
    if (target.includes('user_id') && target.includes('platform_name')) {
      return createServiceError(
        `You already have a ${platformName} account linked.`,
        409,
        ERROR_CODES.CONFLICT
      );
    }
    return createServiceError(
      `The ${platformName} handle '${username}' is already linked or verified by another CodeONE account.`,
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
      'This platform does not support account verification.',
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  const normalizedHandle = normalizePlatformHandle(adapter, platformName, username);

  // Prevent linking a second account for the same platform by the same user
  const existingForUser = await prisma.platformAccount.findFirst({
    where: { userId, platformName },
    select: { id: true, username: true, verificationStatus: true },
  });

  if (existingForUser) {
    throw createServiceError(
      `You already have a ${platformName} account linked (${existingForUser.username}).`,
      409,
      ERROR_CODES.CONFLICT
    );
  }

  // Prevent linking a handle already verified by another user (aligned with idx_platform_verified_handle_unique)
  const existingOtherUser = await prisma.platformAccount.findFirst({
    where: {
      platformName,
      username: { equals: normalizedHandle, mode: 'insensitive' },
      verificationStatus: 'verified',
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

  let createdAccount;
  try {
    createdAccount = await prisma.platformAccount.create({
      data: {
        userId,
        platformName,
        username: normalizedHandle,
        verificationStatus: 'unverified',
        verificationTokenHash: hashChallengeCode(challengeCode),
        verificationExpiresAt: expiresAt,
      },
      select: SAFE_ACCOUNT_SELECT,
    });
  } catch (err) {
    throw mapUniqueConstraintError(err, platformName, normalizedHandle);
  }

  const account = toSafeAccount(createdAccount);
  const verification = buildVerificationInstructions(
    platformName,
    normalizedHandle,
    challengeCode,
    expiresAt
  );

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'PLATFORM_ACCOUNT_LINK_INITIATED',
    resourceType: 'platform_account',
    resourceId: account.id,
    status: 'success',
    metadata: { platformName, username: normalizedHandle },
  });

  return {
    ...account,
    verificationCode: challengeCode,
    verificationExpiresAt: expiresAt.toISOString(),
    account,
    verification,
  };
}

async function verifyAccountOwnership(userId, accountId, payload = {}) {
  const options = typeof payload === 'string' ? { verificationCode: payload } : payload || {};

  let accountRecord = await prisma.platformAccount.findFirst({
    where: { id: accountId, userId },
  });
  if (!accountRecord && typeof prisma.platformAccount.findUnique === 'function') {
    const existing = await prisma.platformAccount.findUnique({
      where: { id: accountId },
      select: ACCOUNT_WITH_CHALLENGE_SELECT,
    });
    if (existing && existing.userId !== userId) {
      await logSecurityEvent({
        actorUserId: userId,
        actorRole: 'user',
        action: 'PLATFORM_ACCOUNT_VERIFY_IDOR_BLOCKED',
        resourceType: 'platform_account',
        resourceId: accountId,
        status: 'denied',
      });
      throw createServiceError(
        'You do not have permission to access this platform account.',
        403,
        ERROR_CODES.AUTHORIZATION_ERROR
      );
    }
    accountRecord = existing;
  }

  if (!accountRecord) {
    throw createServiceError('Platform account not found.', 404, ERROR_CODES.NOT_FOUND);
  }

  if (accountRecord.verificationStatus === 'verified') {
    throw createServiceError(
      'Platform account is already verified.',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  // Explicit challenge initiation / regeneration transitions to 'pending' and persists in PostgreSQL
  const shouldInitiate =
    options.action === 'initiate' ||
    options.regenerate === true ||
    (!options.verificationCode && options.action !== 'verify');

  if (shouldInitiate) {
    const challengeCode = generateChallengeCode();
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

    const updatedPending = await prisma.platformAccount.update({
      where: { id: accountId },
      data: {
        verificationStatus: 'pending',
        verificationTokenHash: hashChallengeCode(challengeCode),
        verificationExpiresAt: expiresAt,
      },
      select: SAFE_ACCOUNT_SELECT,
    });

    await logSecurityEvent({
      actorUserId: userId,
      actorRole: 'user',
      action: 'PLATFORM_ACCOUNT_CHALLENGE_ISSUED',
      resourceType: 'platform_account',
      resourceId: accountId,
      status: 'success',
      metadata: {
        platformName: accountRecord.platformName,
        username: accountRecord.username,
      },
    });

    const verification = buildVerificationInstructions(
      accountRecord.platformName,
      accountRecord.username,
      challengeCode,
      expiresAt
    );

    const safeAccount = toSafeAccount(updatedPending);
    return {
      ...safeAccount,
      verificationCode: challengeCode,
      verificationExpiresAt: expiresAt.toISOString(),
      account: safeAccount,
      verification,
    };
  }

  if (accountRecord.verifiedAt && !accountRecord.verificationTokenHash) {
    throw createServiceError(
      'Verification code has already been used. Request a new verification code.',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  if (!accountRecord.verificationTokenHash || !accountRecord.verificationExpiresAt) {
    throw createServiceError(
      'No active verification challenge found. Request a new verification code.',
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const expiresAtMs = new Date(accountRecord.verificationExpiresAt).getTime();
  if (Number.isNaN(expiresAtMs) || Date.now() > expiresAtMs) {
    await prisma.platformAccount.update({
      where: { id: accountId },
      data: {
        verificationStatus: 'unverified',
        verificationTokenHash: null,
        verificationExpiresAt: null,
      },
    });
    throw createServiceError(
      'Verification code has expired. Please request a new verification code.',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  if (
    options.verificationCode &&
    !codesMatch(accountRecord.verificationTokenHash, options.verificationCode)
  ) {
    throw createServiceError(
      'Incorrect verification code provided.',
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  if (!options.verificationCode) {
    throw createServiceError(
      'A verification code is required.',
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const claim = await prisma.platformAccount.updateMany({
    where: {
      id: accountId,
      userId,
      verificationTokenHash: accountRecord.verificationTokenHash,
      verificationExpiresAt: { gt: new Date() },
    },
    data: {
      verificationStatus: 'pending',
      verificationTokenHash: null,
      verificationExpiresAt: null,
    },
  });
  if (claim.count !== 1) {
    throw createServiceError(
      'Verification code is expired or has already been used.',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const adapter = adapterRegistry.getPlatformAdapter(accountRecord.platformName);
  let verificationOutcome;
  try {
    verificationOutcome = await adapter.verifyOwnership(
      accountRecord.username,
      options.verificationCode
    );
  } catch (err) {
    await prisma.platformAccount.updateMany({
      where: {
        id: accountId,
        userId,
        verificationStatus: 'pending',
        verificationTokenHash: null,
      },
      data: {
        verificationStatus: accountRecord.verificationStatus,
        verificationTokenHash: accountRecord.verificationTokenHash,
        verificationExpiresAt: accountRecord.verificationExpiresAt,
      },
    });
    throw err;
  }
  const isOwner =
    typeof verificationOutcome === 'boolean'
      ? verificationOutcome
      : Boolean(verificationOutcome && verificationOutcome.verified);

  if (!isOwner) {
    await prisma.platformAccount.update({
      where: { id: accountId },
      data: { verificationStatus: 'failed' },
    });
    await logSecurityEvent({
      actorUserId: userId,
      actorRole: 'user',
      action: 'PLATFORM_ACCOUNT_VERIFY_FAILED',
      resourceType: 'platform_account',
      resourceId: accountId,
      status: 'failure',
      metadata: {
        platformName: accountRecord.platformName,
        username: accountRecord.username,
      },
    });
    throw createServiceError(
      'Verification code was not found on your public profile.',
      400,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  let profileSnapshot =
    (verificationOutcome &&
      typeof verificationOutcome === 'object' &&
      verificationOutcome.profileSnapshot) || {
      rating: null,
      rank: null,
    };
  try {
    const fetchedProfile = await adapter.fetchProfile(accountRecord.username);
    if (fetchedProfile && typeof fetchedProfile === 'object') {
      profileSnapshot = { ...profileSnapshot, ...fetchedProfile };
    }
  } catch {
    // Non-fatal if profile snapshot fetch fails after ownership is verified
  }

  const canonicalUsername =
    (typeof profileSnapshot.canonicalHandle === 'string' && profileSnapshot.canonicalHandle.trim()) ||
    (verificationOutcome &&
      typeof verificationOutcome === 'object' &&
      typeof verificationOutcome.canonicalHandle === 'string' &&
      verificationOutcome.canonicalHandle.trim()) ||
    (typeof profileSnapshot.handle === 'string' && profileSnapshot.handle.trim()) ||
    accountRecord.username;

  let updatedAccount;
  try {
    updatedAccount = await prisma.platformAccount.update({
      where: { id: accountId },
      data: {
        username: canonicalUsername,
        verificationStatus: 'verified',
        verificationTokenHash: null,
        verificationExpiresAt: null,
        verifiedAt: new Date(),
        rating: profileSnapshot.rating ?? accountRecord.rating,
        rank: profileSnapshot.rank ?? accountRecord.rank,
      },
      select: SAFE_ACCOUNT_SELECT,
    });
  } catch (err) {
    throw mapUniqueConstraintError(err, accountRecord.platformName, canonicalUsername);
  }

  await logSecurityEvent({
    actorUserId: userId,
    actorRole: 'user',
    action: 'PLATFORM_ACCOUNT_VERIFIED',
    resourceType: 'platform_account',
    resourceId: accountId,
    status: 'success',
    metadata: {
      platformName: accountRecord.platformName,
      username: canonicalUsername,
    },
  });

  return {
    ...toSafeAccount(updatedAccount),
    account: toSafeAccount(updatedAccount),
    verified: true,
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
  verifyAccountOwnership,
  unlinkAccount,
  _CHALLENGE_TTL_MS: CHALLENGE_TTL_MS,
};
