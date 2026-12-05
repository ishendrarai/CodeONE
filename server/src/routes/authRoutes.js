/**
 * src/routes/authRoutes.js
 * Layer: Routes / HTTP Endpoints
 * Responsibility: Mounts /api/v1/auth endpoints for registration, login, refresh, logout, and OAuth.
 * Interaction: Binds authLimiter, validationMiddleware, and delegates to authController.
 */

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authLimiter, refreshLimiter } = require('../middleware/rateLimiter');
const validate = require('../middleware/validationMiddleware');
const Joi = require('joi');
const { registerSchema, loginSchema } = require('../utils/validators');
const configurePassport = require('../config/passport');
const { createOAuthState, validateOAuthState } = require('../middleware/oauthState');
const { verifyTurnstile } = require('../middleware/turnstileMiddleware');

const passport = configurePassport();

function requireOAuthConfiguration(provider) {
  return (req, res, next) => {
    const prefix = provider.toUpperCase();
    if (!process.env[`${prefix}_CLIENT_ID`] || !process.env[`${prefix}_CLIENT_SECRET`]) {
      if (req.accepts('html')) {
        const frontendUrl = process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173';
        const loginUrl = new URL('/login', frontendUrl);
        loginUrl.searchParams.set('error', 'oauth_not_configured');
        loginUrl.searchParams.set('provider', provider);
        return res.redirect(loginUrl.toString());
      }
      return res.status(503).json({
        success: false,
        error: {
          code: 'OAUTH_NOT_CONFIGURED',
          message: `${provider} sign-in is not configured.`,
        },
      });
    }
    return next();
  };
}

router.post('/signup', authLimiter, verifyTurnstile, validate(registerSchema), authController.signup);
router.post('/register', authLimiter, verifyTurnstile, validate(registerSchema), authController.register);
router.post('/login', authLimiter, verifyTurnstile, validate(loginSchema), authController.login);
router.post(
  '/verify-2fa',
  authLimiter,
  validate(
    Joi.object({
      challengeToken: Joi.string().trim().min(10).required(),
      code: Joi.string()
        .trim()
        .pattern(/^(\d{6}|[A-Za-z0-9]{4}-?[A-Za-z0-9]{4})$/)
        .required(),
    })
  ),
  authController.verifyTwoFactor
);
router.post(
  '/resend-2fa',
  authLimiter,
  validate(
    Joi.object({
      challengeToken: Joi.string().trim().min(10).required(),
    })
  ),
  authController.resendTwoFactor
);
router.post('/refresh', refreshLimiter, authController.refresh);
router.post('/logout', refreshLimiter, authController.logout);
router.post(
  '/forgot-password',
  authLimiter,
  verifyTurnstile,
  validate(
    Joi.object({
      email: Joi.string().trim().email().required(),
      turnstileToken: Joi.string().trim().max(4096).allow('', null),
    })
  ),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  authLimiter,
  validate(
    Joi.object({
      token: Joi.string().trim().min(10).required(),
      password: Joi.string()
        .min(12)
        .max(128)
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/)
        .required(),
    })
  ),
  authController.resetPassword
);

router.get(
  '/google',
  authLimiter,
  requireOAuthConfiguration('google'),
  verifyTurnstile,
  createOAuthState('google'),
  (req, res, next) =>
    passport.authenticate('google', {
      scope: ['profile', 'email'],
      prompt: 'select_account',
      state: req.oauthState,
      session: false,
    })(req, res, next)
);
router.get(
  '/google/callback',
  authLimiter,
  requireOAuthConfiguration('google'),
  validateOAuthState('google'),
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173'}/login?error=oauth`,
  }),
  authController.oauthComplete
);
router.get(
  '/github',
  authLimiter,
  requireOAuthConfiguration('github'),
  verifyTurnstile,
  createOAuthState('github'),
  (req, res, next) =>
    passport.authenticate('github', {
      scope: ['user:email'],
      state: req.oauthState,
      session: false,
    })(req, res, next)
);
router.get(
  '/github/callback',
  authLimiter,
  requireOAuthConfiguration('github'),
  validateOAuthState('github'),
  passport.authenticate('github', {
    session: false,
    failureRedirect: `${process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173'}/login?error=oauth`,
  }),
  authController.oauthComplete
);

module.exports = router;
