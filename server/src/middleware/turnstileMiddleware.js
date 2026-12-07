/**
 * src/middleware/turnstileMiddleware.js
 * Layer: Middleware / Security Gate
 * Responsibility: Verifies Cloudflare Turnstile tokens on public auth endpoints when TURNSTILE_SECRET_KEY is configured.
 * Interaction: Mounted before auth controllers on /login, /register, /signup, and /forgot-password.
 */

const axios = require('axios');
const { logSecurityEvent } = require('../services/auditService');

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const SITEVERIFY_TIMEOUT_MS = 8000;

async function postSiteVerify(params) {
  const payload = params.toString();
  const options = {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: SITEVERIFY_TIMEOUT_MS,
  };

  try {
    return await axios.post(SITEVERIFY_URL, payload, options);
  } catch (err) {
    const isTransient = !err.response || err.response.status >= 500;
    if (!isTransient) throw err;
    return axios.post(SITEVERIFY_URL, payload, options);
  }
}

function rejectTurnstile(req, res, statusCode, code, message) {
  if (req.method === 'GET' && req.accepts('html')) {
    const frontendUrl = process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173';
    const loginUrl = new URL('/login', frontendUrl);
    loginUrl.searchParams.set('error', 'turnstile_failed');
    return res.redirect(loginUrl.toString());
  }
  return res.status(statusCode).json({
    success: false,
    error: { code, message },
  });
}

async function verifyTurnstile(req, res, next) {
  const secret = String(process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret || process.env.NODE_ENV === 'test') {
    return next();
  }

  const token = String(
    req.body?.turnstileToken || req.query?.turnstileToken || req.headers['cf-turnstile-response'] || ''
  ).trim();
  if (!token) {
    return rejectTurnstile(
      req,
      res,
      400,
      'TURNSTILE_REQUIRED',
      'Please complete the Cloudflare security verification.'
    );
  }

  try {
    const params = new URLSearchParams({
      secret,
      response: token,
      ...(req.ip ? { remoteip: req.ip } : {}),
    });

    const { data } = await postSiteVerify(params);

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

      return rejectTurnstile(
        req,
        res,
        403,
        'TURNSTILE_FAILED',
        'Cloudflare verification failed. Please refresh the check and try again.'
      );
    }

    return next();
  } catch (err) {
    console.error('[Turnstile] Verification request failed:', err.message);
    return rejectTurnstile(
      req,
      res,
      503,
      'TURNSTILE_UNAVAILABLE',
      'Security verification service is temporarily unavailable. Please try again.'
    );
  }
}

module.exports = { verifyTurnstile };
