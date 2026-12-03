/**
 * src/utils/backupCodes.js
 * Layer: Utilities / Security
 * Responsibility: Generates, hashes, and consumes one-time 2FA recovery/backup codes.
 */

const crypto = require('crypto');

function generateBackupCodes(count = 8) {
  const codes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

function normalizeBackupCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function hashBackupCode(code) {
  return crypto.createHash('sha256').update(normalizeBackupCode(code)).digest('hex');
}

function consumeBackupCode(storedHashes, submittedCode) {
  if (!Array.isArray(storedHashes) || storedHashes.length === 0) {
    return { matched: false, remainingHashes: [] };
  }
  const normalized = normalizeBackupCode(submittedCode);
  if (normalized.length !== 8) {
    return { matched: false, remainingHashes: storedHashes };
  }

  const submittedHash = crypto.createHash('sha256').update(normalized).digest('hex');
  const submittedBuf = Buffer.from(submittedHash, 'hex');
  let matched = false;
  const remainingHashes = [];

  for (const hash of storedHashes) {
    const expectedBuf = Buffer.from(String(hash || ''), 'hex');
    if (
      !matched &&
      expectedBuf.length === submittedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, submittedBuf)
    ) {
      matched = true;
    } else {
      remainingHashes.push(hash);
    }
  }

  return { matched, remainingHashes };
}

module.exports = {
  generateBackupCodes,
  normalizeBackupCode,
  hashBackupCode,
  consumeBackupCode,
};
