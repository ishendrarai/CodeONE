/**
 * src/utils/totp.js
 * Layer: Utilities / Security
 * Responsibility: RFC 6238 TOTP secret generation, otpauth:// URI formatting,
 *                 and timing-safe 6-digit code verification for Google Authenticator.
 */

const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(secret) {
  const cleaned = String(secret || '')
    .toUpperCase()
    .replace(/=+$/, '')
    .replace(/[^A-Z2-7]/g, '');

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpSecret(byteLength = 20) {
  return base32Encode(crypto.randomBytes(byteLength));
}

function buildOtpAuthUrl({ email, secret, issuer = 'CodeONE' }) {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(email)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function generateTotpCodeAt(secret, counter) {
  const key = base32Decode(secret);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1000000).padStart(6, '0');
}

function verifyTotpCode(secret, code, window = 1, nowMs = Date.now()) {
  const normalized = String(code || '').trim();
  if (!/^\d{6}$/.test(normalized) || !secret) {
    return false;
  }

  const currentCounter = Math.floor(nowMs / 1000 / 30);
  const submittedBuf = Buffer.from(normalized, 'utf8');

  for (let offset = -window; offset <= window; offset += 1) {
    const expected = generateTotpCodeAt(secret, currentCounter + offset);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === submittedBuf.length && crypto.timingSafeEqual(expectedBuf, submittedBuf)) {
      return true;
    }
  }
  return false;
}

module.exports = {
  generateTotpSecret,
  buildOtpAuthUrl,
  generateTotpCodeAt,
  verifyTotpCode,
};
