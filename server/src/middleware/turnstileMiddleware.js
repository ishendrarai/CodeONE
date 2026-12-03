/**
 * src/middleware/turnstileMiddleware.js
 * Layer: Middleware / Security Gate
 * Responsibility: Verifies Cloudflare Turnstile tokens on public auth endpoints when TURNSTILE_SECRET_KEY is configured.
 * Interaction: Mounted before auth controllers on /login, /register, /signup, and /forgot-password.
 */

const axios = require('axios');
const { logSecurityEvent } = require('../services/auditService');

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

async function verifyTurnstile(req, res, next) {
  const secret = String(process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret || process.env.NODE_ENV === 'test') {
    return next();
  }

  const token = String(req.body?.turnstileToken || req.headers['cf-turnstile-response'] || '').trim();
  if (!token) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'TURNSTILE_REQUIRED',
        message: 'Please complete the Cloudflare security verification.',
      },
    });
  }

  try {
    const params = new URLSearchParams({
      secret,
      response: token,
      ...(req.ip ? { remoteip: req.ip } : {}),
    });

    const { data } = await axios.post(SITEVERIFY_URL, params.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 5000,
    });

    if (!data?.success) {
      void logSecurityEvent({
        actorUserId: null,
        actorRole: 'anonymous',
        action: 'TURNSTILE_VERIFICATION_FAILED',
        resourceType: 'auth_gate',
        status: 'denied',
        ipAddress: req.ip || null,
        userAgent: req.get('user-agent') || null,
        metadata: { errorCodes: data?.['error-codes'] || [] },
      }).catch(() => {});

      return res.status(403).json({
        success: false,
        error: {
          code: 'TURNSTILE_FAILED',
          message: 'Cloudflare verification failed. Please refresh the check and try again.',
        },
      });
    }

    return next();
  } catch (err) {
    console.error('[Turnstile] Verification request failed:', err.message);
    return res.status(503).json({
      success: false,
      error: {
        code: 'TURNSTILE_UNAVAILABLE',
        message: 'Security verification service is temporarily unavailable. Please try again.',
      },
    });
  }
}

module.exports = { verifyTurnstile };
