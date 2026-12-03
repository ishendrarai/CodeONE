/**
- src/middleware/rateLimiter.js
- Layer: Middleware / Security
- Responsibility: Implements IP/User rate limiting across public authentication
-                 and general API routes to mitigate brute-force and DoS attacks.
- Interaction: Injected into app.js and specific routes in authRoutes.js.
 */

const { ERROR_CODES } = require('../utils/constants');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const prisma = require('../config/database');
const { logSecurityEvent } = require('../services/auditService');

function createRateLimiter(options = {}) {
  const windowMs = options.windowMs || Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;
  const limit = options.max || Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100;

  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests: Boolean(options.skipSuccessfulRequests),
    ...(typeof options.skip === 'function' ? { skip: options.skip } : {}),
    ...(typeof options.keyGenerator === 'function' ? { keyGenerator: options.keyGenerator } : {}),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: async (req, res) => {
      if (typeof options.onLimit === 'function') {
        try {
          await options.onLimit(req);
        } catch (err) {
          console.error('[Rate Limit] Failed to record limit event:', err.message);
        }
      }

      const resetMs = req.rateLimit?.resetTime
        ? new Date(req.rateLimit.resetTime).getTime() - Date.now()
        : windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil(resetMs / 1000));
      res.set('Retry-After', String(retryAfterSeconds));

      return res.status(429).json({
        success: false,
        error: {
          code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
          message: 'Too many requests, please try again later.',
        },
      });
    },
  });
}

const authLimiter = createRateLimiter({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  skipSuccessfulRequests: true,
});

const refreshLimiter = createRateLimiter({
  windowMs: Number(process.env.REFRESH_RATE_LIMIT_WINDOW_MS) || 60 * 1000,
  max: Number(process.env.REFRESH_RATE_LIMIT_MAX) || 30,
  skipSuccessfulRequests: true,
});

const syncLimiter = createRateLimiter({
  windowMs: Number(process.env.SYNC_RATE_LIMIT_WINDOW_MS) || 60 * 1000,
  max: Number(process.env.SYNC_RATE_LIMIT_MAX) || 10,
  keyGenerator: (req) => (req.user?.sub ? `user:${req.user.sub}` : ipKeyGenerator(req.ip)),
});

const coachLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => `user:${req.user.sub}`,
  onLimit: async (req) => {
    const userId = req.user.sub;
    const endpoint = `${req.baseUrl}${req.path}`;
    await prisma.coachUsageLog.create({
      data: {
        userId,
        endpoint,
        status: 'rate_limited',
        latencyMs: 0,
      },
    });
    await logSecurityEvent({
      actorUserId: userId,
      actorRole: 'user',
      action: 'COACH_RATE_LIMITED',
      resourceType: 'ai_coach',
      ipAddress: req.ip,
      userAgent: req.get('user-agent') || null,
      status: 'denied',
      metadata: { endpoint },
    });
  },
});

const generalLimiter = createRateLimiter({
  max: process.env.NODE_ENV === 'development' ? 500 : undefined,
  // Polling endpoints (e.g. sync progress) must not exhaust the general API budget.
  skip: (req) =>
    req.method === 'GET' &&
    (req.path === '/v1/sync/logs' || req.originalUrl?.split('?')[0] === '/api/v1/sync/logs'),
});

module.exports = {
  createRateLimiter,
  authLimiter,
  refreshLimiter,
  syncLimiter,
  coachLimiter,
  generalLimiter,
};
